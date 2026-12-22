import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';
import { createElement } from 'react';

import { openScreen, recordedServer, refusal, smallBrowser } from '../testing/index.ts';
import { GoogleReturnScreen, SignInScreen, SignUpScreen } from './index.ts';

const CLIENT_ID = '1234567890-abc123.apps.googleusercontent.com';
const TRIP = { state: 's'.repeat(43), nonce: 'n'.repeat(43), code_verifier: 'v'.repeat(43) };
const CODE = '4/a-code+from_Google';
const NOT_FINISHED = 'Signing in with Google could not be finished. Try again.';
const NOT_VALID = 'That sign-in link has already been used or is not valid.';

const setup = (client_id: string | null) => Response.json({ client_id });
const signedIn = () => Response.json({ token: 'token-1', expires_at_ms: 1 });

const BUTTONS = [
  { screen: SignInScreen, label: 'Sign in with Google' },
  { screen: SignUpScreen, label: 'Sign up with Google' },
];

for (const { screen, label } of BUTTONS) {
  test(`${screen.name} asks the server whether to show the Google button`, async () => {
    const shown = await openScreen(createElement(screen), {
      browser: smallBrowser(),
      replies: [setup(CLIENT_ID)],
    });
    assert.ok(shown.text().includes(label));
    assert.deepEqual(shown.requests, [
      {
        method: 'GET',
        url: 'https://example.test/api/sign-in/google',
        token: null,
        body: undefined,
      },
    ]);

    for (const reply of [setup(null), refusal(500, 'Broken.'), new TypeError('Failed to fetch')]) {
      const { text } = await openScreen(createElement(screen), {
        browser: smallBrowser(),
        replies: [reply],
      });
      assert.ok(!text().includes('Google'));
    }
  });

  test(`${screen.name} has no Google button in the iPhone app, and does not ask`, async () => {
    const { text, requests } = await openScreen(createElement(screen));
    assert.ok(!text().includes('Google'));
    assert.deepEqual(requests, []);
  });

  test(`the button of ${screen.name} goes to Google with secrets made for that trip`, async () => {
    const browser = smallBrowser();
    const { press } = await openScreen(createElement(screen), {
      browser,
      replies: [setup(CLIENT_ID)],
    });
    await press(label);
    const first_kept = [...browser.kept.values()].join();
    await press(label);

    const [first, second] = browser.left_for.map((address) => new URL(address));
    assert.ok(first && second && browser.left_for.length === 2);
    assert.equal(
      `${first.origin}${first.pathname}`,
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    const { state, nonce, code_challenge, ...fixed } = Object.fromEntries(first.searchParams);
    assert.deepEqual(fixed, {
      response_type: 'code',
      scope: 'openid email',
      client_id: CLIENT_ID,
      redirect_uri: `https://example.test${GOOGLE_RETURN_PATH}`,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    const [kept_state, kept_nonce, code_verifier = ''] = first_kept.split(' ');
    assert.deepEqual([kept_state, kept_nonce], [state, nonce]);
    assert.equal(code_challenge, createHash('sha256').update(code_verifier).digest('base64url'));
    assert.ok(!first.href.includes(code_verifier));
    const secrets = [state, nonce, code_verifier];
    for (const secret of secrets) assert.match(secret ?? '', /^[\w-]{43}$/);
    for (const name of ['state', 'nonce', 'code_challenge']) {
      assert.notEqual(first.searchParams.get(name), second.searchParams.get(name));
    }
    assert.equal(new Set(secrets).size, 3);
  });
}

/** Begins a trip with known secrets, as the button would keep them. */
async function keptTrip(): Promise<Map<string, string>> {
  const browser = smallBrowser();
  const { press } = await openScreen(createElement(SignInScreen), {
    browser,
    replies: [setup(CLIENT_ID)],
  });
  await press('Sign in with Google');
  const [key = ''] = browser.kept.keys();
  return new Map([[key, `${TRIP.state} ${TRIP.nonce} ${TRIP.code_verifier}`]]);
}

interface Return {
  replies?: (Response | Error)[];
  kept?: Map<string, string>;
  /** Signs the device in first. */
  token?: string;
}

// Without `timeStamp`, which React calls to mark the profiler's timeline, not the console.
const CONSOLE_WRITERS = [
  ...['log', 'info', 'debug', 'warn', 'error', 'trace', 'assert', 'dir', 'dirxml', 'table'],
  ...['group', 'groupCollapsed', 'count', 'time', 'timeEnd', 'timeLog'],
];

/** Runs a step, and gives the names of the console's writers that were called meanwhile. */
async function consoleCallsDuring<Outcome>(step: () => Promise<Outcome>) {
  const own = { ...console };
  const called: string[] = [];
  for (const name of CONSOLE_WRITERS) {
    Object.assign(console, { [name]: () => void called.push(name) });
  }
  try {
    return { outcome: await step(), called };
  } finally {
    Object.assign(console, own);
  }
}

/** Opens the page Google sends the browser back to, and checks what must hold however it ends. */
async function comeBack(query: Record<string, string>, { replies = [], kept, token }: Return = {}) {
  const path = `${GOOGLE_RETURN_PATH}?${new URLSearchParams(query)}`;
  const browser = smallBrowser(path, kept ?? (await keptTrip()));
  const { requests, send } = recordedServer(...replies);
  const addresses_when_sent: string[] = [];
  const kept_when_sent: number[] = [];
  const opening = {
    browser,
    token,
    server: {
      requests,
      send: ((url, init) => {
        addresses_when_sent.push(browser.address);
        kept_when_sent.push(browser.kept.size);
        return send(url, init);
      }) as typeof fetch,
    },
  };
  const { outcome: opened, called } = await consoleCallsDuring(() =>
    openScreen(createElement(GoogleReturnScreen), opening),
  );
  assert.deepEqual(called, []);

  const clean_address = `https://example.test${GOOGLE_RETURN_PATH}`;
  assert.equal(browser.address, clean_address);
  assert.deepEqual(opened.params(), []);
  assert.equal(browser.kept.size, 0);
  assert.deepEqual(
    addresses_when_sent,
    requests.map(() => clean_address),
  );
  assert.deepEqual(
    kept_when_sent,
    requests.map(() => 0),
  );
  for (const value of Object.values(query)) {
    assert.ok(value === '' || !opened.text().includes(value));
  }
  return opened;
}

const NOTHING_KEPT = new Map<string, string>();
const ANSWER = { state: TRIP.state, code: CODE, scope: 'email openid', authuser: '0' };

test('a signed-in caregiver at a used return address is told so, and shown the way home', async () => {
  const { text, requests, session } = await comeBack(ANSWER, {
    kept: NOTHING_KEPT,
    token: 'token-0',
  });
  assert.ok(text().includes(NOT_VALID));
  assert.ok(text().includes('Did She Eat home'));
  assert.ok(!text().includes('Back to signing in'));
  assert.deepEqual(requests, []);
  assert.equal(session.getToken(), 'token-0');
});

test('coming back from Google signs in and goes home', async () => {
  const { requests, session, visited } = await comeBack(ANSWER, { replies: [signedIn()] });
  assert.deepEqual(requests, [
    {
      method: 'POST',
      url: 'https://example.test/api/sign-in/google',
      token: null,
      body: { code: CODE, code_verifier: TRIP.code_verifier, nonce: TRIP.nonce },
    },
  ]);
  assert.equal(session.getToken(), 'token-1');
  assert.deepEqual(visited, ['replace /']);
});

const UNSENT = [
  { name: 'another state', query: { ...ANSWER, state: 'x'.repeat(43) }, words: NOT_VALID },
  { name: 'no state', query: { code: CODE }, words: NOT_VALID },
  { name: 'nothing kept', query: ANSWER, kept: NOTHING_KEPT, words: NOT_VALID },
  {
    name: 'nothing kept and an empty state',
    query: { ...ANSWER, state: '' },
    kept: NOTHING_KEPT,
    words: NOT_VALID,
  },
  { name: 'nothing in the address or kept', query: {}, kept: NOTHING_KEPT, words: NOT_VALID },
  { name: 'no code', query: { state: TRIP.state }, words: NOT_FINISHED },
  {
    name: 'a cancelled sign-in',
    query: { state: TRIP.state, error: 'access_denied' },
    words: 'You did not sign in with Google. You can try again, or use your password.',
  },
  {
    name: 'another error, beside a code',
    query: { ...ANSWER, error: 'server_error' },
    words: NOT_FINISHED,
  },
];
for (const { name, query, kept, words } of UNSENT) {
  test(`coming back with ${name} sends nothing and says so`, async () => {
    const { text, requests, session, visited } = await comeBack(
      query as Record<string, string>,
      kept && { kept },
    );
    assert.ok(text().includes(words));
    assert.ok(text().includes('Back to signing in'));
    assert.deepEqual(requests, []);
    assert.equal(session.getStatus(), 'signed_out');
    assert.deepEqual(visited, []);
  });
}

const HAS_PASSWORD = 'This email address already has an account.';
const REFUSED = [
  { name: '401', reply: () => refusal(401, 'It did not work.'), words: 'It did not work.' },
  { name: '404', reply: () => refusal(404, 'Not found.'), words: NOT_FINISHED },
  { name: '409', reply: () => refusal(409, HAS_PASSWORD), words: HAS_PASSWORD },
  { name: '429', reply: () => refusal(429, 'Too many attempts.'), words: 'Too many attempts.' },
  { name: '500', reply: () => refusal(500, 'Went wrong.'), words: 'Went wrong.' },
  {
    name: 'no answer',
    reply: () => new TypeError('Failed to fetch'),
    words: 'The server cannot be reached.',
  },
];
for (const { name, reply, words } of REFUSED) {
  test(`coming back to ${name} from the server says why and stores no token`, async () => {
    const { text, requests, session, visited } = await comeBack(ANSWER, { replies: [reply()] });
    assert.equal(requests.length, 1);
    assert.ok(text().includes(words));
    assert.equal(text().includes('Sign in with your password'), name === '409');
    assert.equal(text().includes('Forgot your password?'), name === '409');
    assert.equal(text().includes('Back to signing in'), name !== '409');
    assert.equal(session.getStatus(), 'signed_out');
    assert.deepEqual(visited, []);
  });
}

test('the address Google sends the browser back to shows the return screen', () => {
  const route_file = new URL(`../app${GOOGLE_RETURN_PATH}.tsx`, import.meta.url);
  assert.equal(
    readFileSync(route_file, 'utf8').trim(),
    "export { GoogleReturnScreen as default } from '@/auth';",
  );
});

test('the page Google sends the browser back to says so when opened in the iPhone app', async () => {
  const { text, requests } = await openScreen(createElement(GoogleReturnScreen));
  assert.ok(text().includes(NOT_VALID));
  assert.deepEqual(requests, []);
});
