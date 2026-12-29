import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import RootLayout from './app/_layout.tsx';
import AccountRoute from './app/account.tsx';
import BabiesRoute from './app/babies.tsx';
import CaregiverRoute from './app/caregiver.tsx';
import FeedingScheduleRoute from './app/feeding-schedule.tsx';
import HouseholdRoute from './app/household.tsx';
import SettingsRoute from './app/settings.tsx';
import StashRoute from './app/stash.tsx';
import DeviceRoute from './app/this-device.tsx';
import { createSignOuts } from './auth/index.ts';
import { NO_NEW_BUILD } from './install/index.ts';
import { PALETTES } from './theme/index.ts';
import {
  memoryStorage,
  noContent,
  openScreen,
  router_background,
  smallServer,
  themeColor,
} from './testing/index.ts';

const layout = createElement(RootLayout);

test('a signed-out visitor is sent to sign in when the app opens', async () => {
  const { text } = await openScreen(layout, { is_app_start: true });
  assert.equal(text(), 'blocked, go to  sign-in sign-in sign-up forgot-password check-your-email');
});

test('a signed-in caregiver opens the app at home, not at the screens for signing in', async () => {
  const { text } = await openScreen(layout, { token: 'token-1', is_app_start: true });
  assert.equal(
    text(),
    'index day log-bottle log-breast-feeding log-pumping log-weigh-in feeding-schedule stash settings this-device babies baby household caregiver account blocked, go to  index',
  );
});

test('the address of the feeding schedule opens its screen', async () => {
  const opening = { token: 'token-1', server: smallServer() };
  const { text } = await openScreen(createElement(FeedingScheduleRoute), opening);
  assert.ok(text().includes('Feeding schedule for Testling'));
});

test('the address of the frozen milk opens its screen', async () => {
  const opening = { token: 'token-1', server: smallServer() };
  const { text } = await openScreen(createElement(StashRoute), opening);
  assert.ok(text().includes('Frozen milk'));
});

test('each address that settings lead to opens its screen', async () => {
  for (const [route, title] of [
    [SettingsRoute, 'Settings'],
    [DeviceRoute, 'This device'],
    [BabiesRoute, 'Babies'],
    [HouseholdRoute, 'Household'],
    [CaregiverRoute, 'That person is not in your household.'],
    [AccountRoute, 'Account'],
  ] as const) {
    const opening = { token: 'token-1', server: smallServer() };
    const { text } = await openScreen(createElement(route), opening);
    assert.ok(text().includes(title), title);
  }
});

test('the layout looks for a new build of the website, and offers it above the screens', async () => {
  let watches = 0;
  const watch = () => void (watches += 1);
  const new_build = { ...NO_NEW_BUILD, watch, isReady: () => true };
  const { text } = await openScreen(layout, { new_build, is_app_start: true });
  assert.equal(watches, 1);
  assert.match(text(), /^A new version is ready\. Update blocked, go to/);
});

test('nothing is shown until the device knows whether it is signed in', () => {
  assert.equal(renderToStaticMarkup(layout), '');
});

test('a kept sign-out is sent when the app opens, and when it returns to the front', async () => {
  const storage = memoryStorage();
  const signOut = () => Promise.reject(new Error('never called'));
  const { add } = createSignOuts({ storage, signOut });
  await add('token-0');
  const { requests, changeAppState } = await openScreen(layout, {
    storage,
    is_app_start: true,
    replies: [new TypeError('Failed to fetch'), new TypeError('Failed to fetch'), noContent()],
  });
  assert.equal(requests.length, 1);

  await changeAppState('background');
  assert.equal(requests.length, 1);
  await changeAppState('active');
  assert.equal(requests.length, 2);
  await changeAppState('active');
  await changeAppState('active');
  assert.deepEqual(
    requests.map(({ url, token }) => [url, token]),
    Array(3).fill(['https://example.test/api/sign-out', 'Bearer token-0']),
  );
});

test('the page around the app is dark until the caregiver chooses light', async () => {
  const pageStyle = () => ({ ...document.documentElement.style });
  await openScreen(layout, { is_app_start: true });
  assert.equal(pageStyle().backgroundColor, PALETTES.dark.ground);
  assert.equal(pageStyle().colorScheme, 'dark');
  assert.equal(themeColor(), PALETTES.dark.ground);
  assert.equal(router_background.color, PALETTES.dark.ground);

  const storage = memoryStorage(new Map([['theme', 'light']]));
  const { services } = await openScreen(layout, { storage, is_app_start: true });
  assert.equal(services.theme_name.get(), 'light');
  assert.equal(pageStyle().backgroundColor, PALETTES.light.ground);
  assert.equal(themeColor(), PALETTES.light.ground);
  assert.equal(router_background.color, PALETTES.light.ground);
});

test('the page a browser shows before the app runs, and the launch screen, are dark', () => {
  const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const page = read('public/index.html');
  assert.ok(page.includes(`background-color: ${PALETTES.dark.ground}`));
  assert.ok(page.includes(`<meta name="theme-color" content="${PALETTES.dark.ground}" />`));

  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.background_color, PALETTES.dark.ground);
  assert.equal(manifest.theme_color, PALETTES.dark.ground);

  const { expo } = JSON.parse(read('app.json'));
  assert.equal(expo.userInterfaceStyle, 'dark');
  const [, splash] = expo.plugins.find(([name]: [string]) => name === 'expo-splash-screen');
  assert.equal(splash.backgroundColor, PALETTES.dark.ground);
});
