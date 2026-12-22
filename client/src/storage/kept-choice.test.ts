import assert from 'node:assert/strict';
import { test } from 'node:test';

import { memoryStorage } from '../testing/index.ts';
import { createKeptChoice } from './index.ts';

const readUnits = (text: string) => (text === 'us' || text === 'metric' ? text : undefined);
const choiceIn = (storage = memoryStorage()) =>
  createKeptChoice({ storage, key: 'units', first_value: 'us', read: readUnits });

test('the first value holds until another is chosen, and the choice is kept', async () => {
  const storage = memoryStorage();
  const units = choiceIn(storage);
  await units.load();
  assert.equal(units.get(), 'us');
  await units.choose('metric');
  assert.equal(units.get(), 'metric');

  const after_restart = choiceIn(storage);
  await after_restart.load();
  assert.equal(after_restart.get(), 'metric');
});

test('a kept text that is no longer a choice is passed over', async () => {
  const units = choiceIn(memoryStorage(new Map([['units', 'stones']])));
  await units.load();
  assert.equal(units.get(), 'us');
});

test('a storage that fails still lets the app open, and the choice hold until it closes', async () => {
  const refuse = () => Promise.reject(new Error('The storage is full.'));
  const units = choiceIn({ read: refuse, write: refuse, remove: refuse });
  await units.load();
  assert.equal(units.get(), 'us');
  await units.choose('metric');
  assert.equal(units.get(), 'metric');
});

test('those who asked hear of a change until they stop listening', async () => {
  const units = choiceIn();
  let changes = 0;
  const stopListening = units.subscribe(() => (changes += 1));
  await units.choose('metric');
  stopListening();
  await units.choose('us');
  assert.equal(changes, 1);
});
