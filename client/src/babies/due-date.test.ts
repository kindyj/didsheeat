import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';

import { BABY, openScreen, smallBrowser, smallServer } from '../testing/index.ts';
import { BabyScreen } from './index.ts';

const screen = createElement(BabyScreen);
const DUE_DATE = 'Due date (optional)';

test('a baby is added with a due date, which must be a day that exists', async () => {
  const server = smallServer({ babies: [] });
  const { text, type, press } = await openScreen(screen, { token: 'token-1', server });
  await type('Name', 'Mockling');
  await type(DUE_DATE, '2026-02-30');
  await press('Add baby');
  assert.ok(text().includes('Write the due date as year-month-day'));
  assert.deepEqual(server.writes(), []);
  await type(DUE_DATE, '2026-02-20');
  await press('Add baby');
  assert.equal(server.kept.babies[0]?.due_date, '2026-02-20');
});

test('the due date of a baby is kept when its form is saved, and can be taken away', async () => {
  const server = smallServer({ babies: [{ ...BABY, due_date: '2026-02-20' }] });
  const { type, press, catchUp } = await openScreen(screen, {
    token: 'token-1',
    server,
    browser: smallBrowser(`/baby?id=${BABY.id}`),
  });
  await catchUp();
  await press('Save changes');
  assert.equal(server.kept.babies[0]?.due_date, '2026-02-20');
  await type(DUE_DATE, '');
  await press('Save changes');
  assert.equal(server.kept.babies[0]?.due_date, null);
});
