/**
 * Uses the built website in an installed Chrome, and fails when the browser says that the site's own
 * Content-Security-Policy refused something. Run by `npm run test:browser`, after `npm run
 * build:web`. Chrome opens no window and has a profile of its own. Nothing leaves this machine.
 */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { basename, join } from 'node:path';
import { after, before, test, type TestContext } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';

import { systemClock } from '../ports/system-clock.ts';
import { mailedToken } from './caregivers.ts';
import { ADAS_CLAIMS, signIdToken, standInGoogle } from './google.ts';
import { startTestServer } from './test-server.ts';

const client_dir = join(import.meta.dirname, '..', '..', '..', 'client');
const GOOGLE = 'https://accounts.google.com';
/** The app sends somebody who is signed in away from these. */
const SIGNED_OUT_SCREENS = ['/sign-in', '/sign-up', '/forgot-password', '/check-your-email'];
/** Every other screen the app has, a new one included. */
const SCREENS = readdirSync(join(client_dir, 'src', 'app'))
  .filter((name) => name !== '_layout.tsx')
  .map((name) => `/${basename(name, '.tsx').replace(/^index$/, '')}`)
  .filter((path) => !SIGNED_OUT_SCREENS.includes(path));

/** Runs in each page before its first script. It is text because the server's types have no page. */
const REPORT_REFUSALS = `document.addEventListener('securitypolicyviolation', (event) => {
  console.error('Content Security Policy event:', event.effectiveDirective, event.blockedURI);
});`;

let chrome: Browser;
before(async () => {
  chrome = await chromium.launch({ channel: 'chrome', headless: true });
});
after(() => chrome.close());

/** The built website on a server of its own, and a browser that has never been there. */
async function openWebsite(t: TestContext) {
  const google = standInGoogle();
  const server = await startTestServer(
    { clock: systemClock, google },
    { web_dir: join(client_dir, 'dist') },
  );
  t.after(server.stop);
  const { port } = server.server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;

  const context = await chrome.newContext({ baseURL: origin, serviceWorkers: 'allow' });
  t.after(() => context.close());
  const problems = new Set<string>();
  await context.addInitScript(REPORT_REFUSALS);
  context.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.add(message.text());
  });
  context.on('weberror', (error) => problems.add(String(error.error())));
  // Google's page is an empty one here. A request to anywhere else is a problem.
  await context.route(
    (address) => address.origin !== origin,
    async (route) => {
      const address = route.request().url();
      if (address.startsWith(`${GOOGLE}/`)) {
        await route.fulfill({ contentType: 'text/html', body: '<title>Google</title>' });
        return;
      }
      problems.add(`asked for ${address}`);
      await route.abort();
    },
  );
  return { server, google, context, page: await context.newPage(), problems };
}

/** Opens an address and waits until its screen has drawn what it loads. */
async function openScreen(page: Page, address: string) {
  await page.goto(address);
  await page.locator('#root').getByText(/\S/).first().waitFor();
  await page.getByText('Loading…').waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).pathname, new URL(address, page.url()).pathname);
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('the browser refuses nothing of the website in use', async (t) => {
  const { server, context, page, problems } = await openWebsite(t);

  for (const path of SIGNED_OUT_SCREENS) await openScreen(page, path);

  await openScreen(page, '/sign-up');
  await page.getByLabel('Email address').fill('ada@example.com');
  await page.getByLabel('Password (at least 10 characters)').fill('a long password');
  await press(page, 'Create account');
  await page.waitForURL('**/check-your-email');
  await openScreen(page, `/confirm-email#token=${mailedToken(server, 'ada@example.com')}`);
  await press(page, 'Confirm my address');
  await page.getByText('Your account is ready.').waitFor();

  await openScreen(page, '/sign-in');
  await page.getByLabel('Email address').fill('ada@example.com');
  await page.getByLabel('Password', { exact: true }).fill('a long password');
  await press(page, 'Sign in');
  await page.getByLabel('Name').fill('Robin');
  await press(page, 'Add baby');
  await press(page, 'Bottle');
  await page.getByRole('radio', { name: 'Formula', exact: true }).click();
  await page.getByLabel('Amount in').fill('90');
  await press(page, 'Save feeding');
  await press(page, 'More');

  for (const path of SCREENS) await openScreen(page, path);
  assert.deepEqual([...problems], []);

  // Once the worker answers it has kept the whole build, and opens it when the server is gone.
  while (!(await page.goto('/privacy'))?.fromServiceWorker()) await page.waitForTimeout(100);
  server.server.closeAllConnections();
  server.server.close();
  const kept_page = await context.newPage();
  await openScreen(kept_page, '/terms');
  assert.deepEqual([...problems], []);
});

test('the browser refuses nothing on the way to Google and back', async (t) => {
  const { google, page, problems } = await openWebsite(t);

  await openScreen(page, '/sign-in');
  await press(page, 'Sign in with Google');
  await page.waitForURL(`${GOOGLE}/**`);
  const trip = new URL(page.url()).searchParams;
  const now_secs = Math.floor(systemClock.now().getTime() / 1000);
  google.id_token = signIdToken({
    ...ADAS_CLAIMS,
    nonce: trip.get('nonce'),
    iat: now_secs,
    exp: now_secs + 3600,
  });
  await page.goto(`${GOOGLE_RETURN_PATH}?code=a-code&state=${trip.get('state')}`);
  await page.getByText('Who are you feeding?').waitFor();

  assert.equal(new URL(page.url()).pathname, '/');
  assert.deepEqual([...problems], []);
});

test('a policy that leaves out a style is noticed', async (t) => {
  const { context, page, problems } = await openWebsite(t);
  await withoutStyleHashes(context);

  await page.goto('/privacy');
  await page.getByText('Did She Eat').first().waitFor();

  assert.match([...problems].join('\n'), /Content Security Policy event: style-src-elem inline/);
});

async function withoutStyleHashes(context: BrowserContext) {
  await context.route('**/privacy', async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    const policy = headers['content-security-policy']?.replace(/ 'sha256-[^']+'/g, '') ?? '';
    await route.fulfill({ response, headers: { ...headers, 'content-security-policy': policy } });
  });
}
