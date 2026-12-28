import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import {
  BABY,
  memoryStorage,
  ouncesStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  smallServer,
  weighIn,
} from '../testing/index.ts';
import { DayScreen } from '../timeline/index.ts';
import { LogWeighInScreen } from './index.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const open = async (
  screen: typeof DayScreen,
  server = smallServer(),
  storage = ouncesStorage(),
) => ({
  server,
  ...(await openScreen(createElement(screen), { token: 'token-1', server, storage })),
});

test('a weight typed in pounds and ounces is sent in grams', async () => {
  const { type, press, server, visited } = await open(LogWeighInScreen);
  await type('Pounds', '7');
  await type('Ounces', '8.5');
  await press('Unclothed');
  await press('Save weigh-in');
  const [saved] = server.writes();
  assert.match(saved?.url ?? '', /\/api\/weigh-ins\/[0-9a-f-]{36}$/);
  assert.deepEqual(saved?.body, {
    baby_id: BABY.id,
    weight_grams: 3416,
    is_clothed: false,
    occurred_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    note: null,
    updated_at_ms: OPENED_AT_MS,
  });
  assert.deepEqual(visited, ['dismissTo /']);
});

test('a caregiver who chose metric units types kilograms', async () => {
  const storage = memoryStorage(new Map([['display_units', 'metric']]));
  const { type, press, server } = await open(LogWeighInScreen, smallServer(), storage);
  await type('Weight in kg', '3.45');
  await press('Clothed');
  await press('Save weigh-in');
  assert.equal(server.kept.weigh_ins[0]?.weight_grams, 3450);
  assert.equal(server.kept.weigh_ins[0]?.is_clothed, true);
});

test('what is not a weight is not sent, and a save that fails can be sent again', async () => {
  const { text, type, press, server } = await open(LogWeighInScreen);
  await press('Save weigh-in');
  assert.ok(text().includes('Enter whole pounds'));
  await type('Pounds', '7');
  await type('Ounces', '17');
  await press('Save weigh-in');
  assert.ok(text().includes('ounces below 16'));
  assert.deepEqual(server.writes(), []);

  await type('Ounces', '7');
  await press('Save weigh-in');
  assert.ok(text().includes('Choose clothed or unclothed.'));
  assert.deepEqual(server.writes(), []);

  await press('Clothed');
  server.failure = offline;
  await press('Save weigh-in');
  assert.ok(text().includes('cannot be reached'));
  server.failure = undefined;
  await press('Save weigh-in');
  assert.equal(server.writes()[1]?.url, server.writes()[0]?.url);
  assert.equal(server.kept.weigh_ins.length, 1);
});

test('the weigh-ins before are listed below the form, the newest first, and can be changed', async () => {
  const weigh_ins = [
    weighIn({ occurred_at_ms: OPENED_AT_MS - 20 * DAY_MS, weight_grams: 3175, is_clothed: true }),
    weighIn({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      occurred_at_ms: OPENED_AT_MS - 2 * DAY_MS,
      weight_grams: 3416,
    }),
  ];
  const { text, press, type, server, visited } = await open(
    LogWeighInScreen,
    smallServer({ weigh_ins }),
  );
  assert.ok(text().indexOf('7 lb 8.5 oz') < text().indexOf('7 lb 0 oz'));
  assert.ok(text().includes('7 lb 0 oz, clothed'));
  assert.ok(!text().includes('8.5 oz,'), 'nothing is said of one from before');
  assert.ok(text().includes('Wed, Dec 31') && text().includes('Sat, Dec 13'));

  await press('Wed, Dec 31');
  await type('Ounces', '9');
  await press('Save changes');
  assert.ok(server.writes()[0]?.url.endsWith('bbbbbbbbbbbb'));
  assert.deepEqual(visited, []);
  assert.ok(text().includes('7 lb 9 oz'));
});

test('a weigh-in says its percentile, in the list and in the day, when it has one', async () => {
  for (const [weight_percentile, words] of [
    [45.4, '45th percentile for weight at this age (WHO)'],
    [1, '1st percentile for'],
    [22.3, '22nd percentile for'],
    [3, '3rd percentile for'],
    [11, '11th percentile for'],
    [11.9, '12th percentile for'],
    [13, '13th percentile for'],
    [99, '99th percentile for'],
    [0.9, 'Below the 1st percentile for weight at this age (WHO)'],
    [99.1, 'Above the 99th percentile for weight at this age (WHO)'],
  ] as const) {
    for (const screen of [LogWeighInScreen, DayScreen]) {
      const server = smallServer({ weigh_ins: [weighIn({ is_clothed: true, weight_percentile })] });
      const { text } = await open(screen, server, memoryStorage());
      assert.ok(text().includes(`3.5 kg, clothed. ${words}`), text());
    }
  }
  const server = smallServer({ weigh_ins: [weighIn({})] });
  const { text } = await open(LogWeighInScreen, server);
  assert.ok(!text().includes('percentile'));
});

test('a percentile by corrected age says so, and is the only one shown', async () => {
  for (const screen of [LogWeighInScreen, DayScreen]) {
    const corrected = weighIn({ weight_percentile: 45.4, is_age_corrected: true });
    const { text } = await open(screen, smallServer({ weigh_ins: [corrected] }), memoryStorage());
    assert.ok(text().includes('3.5 kg. 45th percentile for weight at corrected age (WHO)'));
    assert.ok(!text().includes('at this age'));
  }
});

test('a weigh-in is changed and deleted from the day', async () => {
  const server = smallServer({ weigh_ins: [weighIn({ weight_grams: 3416, note: 'Clinic' })] });
  const { text, press, type } = await open(DayScreen, server);
  assert.ok(text().includes('Weighed 7 lb 8.5 oz') && text().includes('Clinic'));
  await press('3:10 am');
  await type('Note (optional)', '');
  await press('Save changes');
  assert.deepEqual(server.writes()[0]?.body, {
    baby_id: BABY.id,
    weight_grams: 3416,
    is_clothed: null,
    occurred_at_ms: OPENED_AT_MS,
    utc_offset_mins: 0,
    note: null,
    updated_at_ms: OPENED_AT_MS + 1,
  });
  await press('3:10 am');
  await press('Delete this weigh-in');
  await press('Delete for good');
  assert.ok(!text().includes('Weighed'));
});

test('an unclothed weigh-in says so in the list and the day, and stays unclothed when its note is changed', async () => {
  const unclothed = () =>
    smallServer({ weigh_ins: [weighIn({ weight_grams: 3416, is_clothed: false })] });
  const list = await open(LogWeighInScreen, unclothed());
  assert.ok(list.text().includes('7 lb 8.5 oz, unclothed'));

  const server = unclothed();
  const { text, press, type } = await open(DayScreen, server);
  assert.ok(text().includes('Weighed 7 lb 8.5 oz, unclothed'));
  await press('3:10 am');
  await type('Note (optional)', 'Clinic');
  await press('Save changes');
  const sent = server.writes()[0]?.body as { is_clothed: boolean | null; note: string | null };
  assert.deepEqual([sent.is_clothed, sent.note], [false, 'Clinic']);
  assert.ok(text().includes('Weighed 7 lb 8.5 oz, unclothed'));
});
