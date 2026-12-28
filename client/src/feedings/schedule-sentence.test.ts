import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WEEKDAYS, type FeedingSchedule } from '@didsheeat/shared';
import { createElement } from 'react';

import {
  BABY,
  feedingSchedule,
  memoryStorage,
  offline,
  OPENED_AT_MS,
  openScreen,
  scheduleParts,
  smallServer,
} from '../testing/index.ts';
import { FeedingScheduleScreen } from './index.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const TWIN = { ...BABY, id: '55555555-5555-4555-8555-555555555555', name: 'Mockling' };

/** The screen is opened on a Friday. */
async function open(
  changed: Partial<FeedingSchedule> | undefined,
  { display_units = 'metric', babies = [BABY] } = {},
) {
  const feeding_schedules = changed ? [feedingSchedule(changed)] : [];
  const server = smallServer({ babies, feeding_schedules });
  const storage = memoryStorage(new Map([['display_units', display_units]]));
  const opened = await openScreen(createElement(FeedingScheduleScreen), {
    token: 'token-1',
    server,
    storage,
  });
  await opened.catchUp();
  const parts = scheduleParts(opened, display_units === 'us' ? 'oz' : 'ml');
  return { server, ...opened, ...parts };
}

const DRAWN = { volume_ml: 90, maximum_volume_ml: 120 };
const HOME_WORDS =
  'On home, “Next feeding” is a whole bottle. “If fed now” is less soon after a feeding, and more after a long gap.';

test('a schedule reads as a sentence, with what the day comes to and what is next', async () => {
  const { words } = await open(DRAWN);
  for (const expected of [
    'Testling has 8 feedings a day, with 90 ml in each bottle.',
    'That is 720 ml a day, one feeding about every 3 h.',
    'On Mon and Thu each bottle goes up by 4 ml until a bottle has 120 ml.',
    'Next: 94 ml in each bottle from Mon, 752 ml a day.',
    'Right now it is going up.',
    HOME_WORDS,
  ]) {
    assert.ok(words().includes(expected), `${expected}\n${words()}`);
  }
});

test('a schedule that is not set yet asks for what is missing', async () => {
  const { words, press } = await open(undefined);
  for (const expected of [
    'Testling has 8 feedings a day, with how much? in each bottle.',
    'One feeding about every 3 h.',
    'On which days? each bottle goes up by how much? until you stop it.',
    'The amount goes up by itself on the days you choose.',
    'Right now it is going up.',
    HOME_WORDS,
  ]) {
    assert.ok(words().includes(expected), `${expected}\n${words()}`);
  }
  assert.ok(!words().includes('That is'));
  await press('Save schedule');
  assert.ok(words().includes('Choose how much is in each bottle. Save schedule'));
});

const SHAPES: [string, Partial<FeedingSchedule>, string[]][] = [
  [
    'paused',
    { ...DRAWN, is_paused: true },
    ['Right now it is paused at 90 ml.', 'While paused, each bottle stays the same.'],
  ],
  [
    'at its maximum',
    { ...DRAWN, maximum_volume_ml: 90 },
    ['Right now it is at its maximum.', 'Each bottle stays the same from here.'],
  ],
  [
    'at the most a bottle can have',
    { volume_ml: 2000 },
    [
      'until you stop it.',
      'Right now it is as high as it goes.',
      'Each bottle stays the same from here.',
    ],
  ],
  ['about to reach it', { ...DRAWN, maximum_volume_ml: 92 }, ['Next: 92 ml in each bottle']],
  [
    'every day',
    { ...DRAWN, step_weekdays: [...WEEKDAYS] },
    ['Every day each bottle goes up by 4 ml', 'Next: 94 ml in each bottle from Sat'],
  ],
  [
    'on the weekday it is today',
    { ...DRAWN, step_weekdays: ['friday'] },
    ['On Fri each bottle', 'Next: 94 ml in each bottle from next Fri, 752 ml a day.'],
  ],
  [
    'one feeding a day',
    { ...DRAWN, feedings_per_day: 1 },
    ['has 1 feeding a day', 'That is 90 ml a day, one feeding about every 24 h.'],
  ],
  [
    'feedings that do not divide the day',
    { ...DRAWN, feedings_per_day: 7 },
    ['one feeding about every 3 h 25 min.'],
  ],
];
for (const [shape, changed, sentences] of SHAPES) {
  test(`the words of a schedule: ${shape}`, async () => {
    const { words } = await open(changed);
    for (const expected of sentences) assert.ok(words().includes(expected), words());
    if (!sentences.some((sentence) => sentence.startsWith('Next'))) {
      assert.equal(words().includes('Next:'), !sentences.some((said) => said.includes('stays')));
    }
  });
}

test('in ounces every amount says oz, and a total of rounded bottles says about', async () => {
  // 3 oz, going up by a quarter of an ounce, to at most 4 oz.
  const inOunces = { volume_ml: 89, step_volume_ml: 7, maximum_volume_ml: 118 };
  const { words, openPart, field, labelOf } = await open(inOunces, { display_units: 'us' });
  for (const expected of [
    'with 3 oz in each bottle.',
    'That is about 24 oz a day, one feeding',
    'goes up by 0.25 oz until a bottle has 4 oz.',
    'Next: 3.25 oz in each bottle from Mon, about 26 oz a day.',
  ]) {
    assert.ok(words().includes(expected), `${expected}\n${words()}`);
  }
  assert.ok(!words().includes(' ml'));
  await openPart('bottle');
  assert.equal(field(labelOf('bottle')).value, '3');
  assert.ok(words().includes('8 feedings of 3 oz is about 24 oz a day.'));
});

test('the sheet of the amount says that it is one bottle, and what the day comes to', async () => {
  const { words, openPart, type, labelOf, press, server } = await open(DRAWN);
  await openPart('bottle');
  assert.ok(
    words().includes(
      'In each bottle Done Amount in each bottle now One bottle, not the whole day.',
    ),
  );
  assert.ok(words().includes('8 feedings of 90 ml is 720 ml a day.'));
  assert.ok(words().includes('This is today’s amount, even if today is a day it goes up.'));
  await type(labelOf('bottle'), '95');
  assert.ok(words().includes('8 feedings of 95 ml is 760 ml a day.'));
  // The sentence waits for Done, and the server for Save.
  assert.ok(words().includes('with 90 ml in each bottle.'));
  await press('Done');
  assert.ok(words().includes('with 95 ml in each bottle.'));
  assert.ok(words().includes('That is 760 ml a day'));
  assert.deepEqual(server.writes(), []);
});

test('the sheet of the step says what the first rise makes, chosen days or not', async () => {
  const { words, change, openPart, type, labelOf } = await open(undefined);
  await openPart('step');
  assert.ok(!words().includes('The first time, each'));
  await change('bottle', '90');
  await openPart('step');
  await type(labelOf('step'), '6');
  assert.ok(words().includes('The first time, each bottle goes from 90 ml to 96 ml.'));
});

test('a sheet refuses what it cannot read, and can be left as it was', async () => {
  const { words, openPart, type, labelOf, press, shown } = await open(DRAWN);
  const refusal = 'Enter the amount in each bottle in ml, up to 2000.';
  for (const wrong of ['', 'lots', '0', '2001']) {
    await openPart('bottle');
    await type(labelOf('bottle'), wrong);
    assert.ok(!words().includes(refusal), wrong);
    await press('Done');
    assert.ok(words().includes(refusal), wrong);
    await press('Leave it as it was');
    assert.ok(!words().includes(refusal), wrong);
    assert.equal(shown('bottle'), '90 ml');
  }
});

test('the days cannot all be taken away once there are some', async () => {
  const { words, press } = await open(DRAWN);
  await press('On Mon and Thu');
  await press('Mon');
  await press('Thu');
  await press('Done');
  assert.ok(words().includes('Choose the days it goes up.'));
  await press('Leave it as it was');
  assert.ok(words().includes('On Mon and Thu each bottle'));
});

test('a sheet opened after midnight and not changed keeps the day the amount was right on', async () => {
  const { passTime, openPart, press, server } = await open(DRAWN);
  await passTime(3 * DAY_MS);
  await openPart('bottle');
  await press('Done');
  await press('Save schedule');
  assert.equal((server.writes()[0]?.body as { set_at_ms: number }).set_at_ms, OPENED_AT_MS);
});

test('Save stays under a second quick press, and only then does the screen go home', async () => {
  const { press, isDisabled, passTime, visited, server } = await open(DRAWN);
  await press('Save schedule');
  assert.ok(isDisabled('Saved'));
  assert.deepEqual(visited, []);
  await passTime(700);
  assert.deepEqual(visited, ['dismissTo /']);
  await passTime(700);
  assert.deepEqual(visited, ['dismissTo /']);
  assert.equal(server.writes().length, 1);
});

test('with several babies the title leaves the name to the row and the sentence', async () => {
  const { words } = await open(DRAWN, { babies: [BABY, TWIN] });
  assert.ok(!words().includes('Feeding schedule for'));
  assert.ok(words().includes('Feeding schedule Testling Mockling Testling has 8 feedings a day'));
});

test('every part is a button of 44 points that is heard with the words around it', async () => {
  const { button } = await open(DRAWN);
  for (const heard of [
    'Testling has 8 feedings a day',
    'with 90 ml in each bottle',
    'On Mon and Thu',
    'each bottle goes up by 4 ml',
    'until a bottle has 120 ml',
    'Right now it is going up',
  ]) {
    assert.equal(button(heard).accessibilityRole, 'button', heard);
    const { style } = button(heard);
    const styles = typeof style === 'function' ? style({ pressed: false } as never) : style;
    assert.match(JSON.stringify(styles), /"minHeight":44/, heard);
  }
});

/** The unseen areas over the page that take a press in place of what is below them. */
const shieldsOf = ({ areas }: Pick<Awaited<ReturnType<typeof open>>, 'areas'>) =>
  areas().filter(({ testID }) => testID === 'press-shield');

test('a second quick press is kept from what a sheet puts under the finger, or uncovers', async () => {
  const opened = await open(DRAWN);
  assert.equal(shieldsOf(opened).length, 0);
  await opened.press('Right now it is going up');
  const [shield] = shieldsOf(opened);
  assert.ok(shield);
  assert.ok(shield.onStartShouldSetResponder?.({} as never));
  const { position, top, right, bottom, left } = shield.style;
  assert.deepEqual([position, top, right, bottom, left], ['absolute', 0, 0, 0, 0]);
  await opened.passTime(500);
  assert.equal(shieldsOf(opened).length, 0);

  await opened.press('Done');
  assert.equal(shieldsOf(opened).length, 1);
  await opened.passTime(500);
  assert.equal(shieldsOf(opened).length, 0);

  // Each opening and closing has its own.
  await opened.press('On Mon and Thu');
  assert.equal(shieldsOf(opened).length, 1);
  await opened.passTime(500);
  await opened.press('Done');
  assert.equal(shieldsOf(opened).length, 1);
});

test('no part can be changed while a save is under way or has just been made', async () => {
  const { press, isDisabled, catchUp, server } = await open(DRAWN);
  const parts = [
    'Testling has 8 feedings a day',
    'with 90 ml in each bottle',
    'On Mon and Thu',
    'each bottle goes up by 4 ml',
    'until a bottle has 120 ml',
    'Right now it is going up',
  ];
  const areDisabled = () => parts.map(isDisabled);
  assert.deepEqual(areDisabled(), Array(6).fill(false));

  const releaseFailure = server.hold();
  await press('Save schedule');
  assert.deepEqual(areDisabled(), Array(6).fill(true));
  server.failure = offline;
  releaseFailure();
  await catchUp();
  assert.deepEqual(areDisabled(), Array(6).fill(false));

  server.failure = undefined;
  await press('Save schedule');
  assert.ok(isDisabled('Saved'));
  assert.deepEqual(areDisabled(), Array(6).fill(true));
});

test('the same amount typed again after midnight is that day’s amount', async () => {
  const { passTime, change, press, server } = await open(DRAWN);
  await passTime(3 * DAY_MS);
  await change('bottle', '90');
  await press('Save schedule');
  const { volume_ml, set_at_ms } = server.kept.feeding_schedules[0] ?? {};
  assert.deepEqual([volume_ml, set_at_ms], [90, OPENED_AT_MS + 3 * DAY_MS]);
});

test('a blank typed in and emptied again closes without a refusal', async () => {
  const { openPart, type, labelOf, press, shown, words } = await open(undefined);
  await openPart('bottle');
  await type(labelOf('bottle'), '9');
  await type(labelOf('bottle'), '');
  await press('Done');
  assert.ok(!words().includes('Enter the amount'));
  assert.equal(shown('bottle'), 'how much?');
});

test('on a screen left open until the day it goes up, that day is today', async () => {
  const { passTime, words } = await open({ ...DRAWN, step_weekdays: ['saturday'] });
  assert.ok(words().includes('in each bottle from Sat,'));
  await passTime(DAY_MS);
  assert.ok(words().includes('in each bottle from today,'));
});
