import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { parseBody } from './reply-error.ts';

const LOAD_AGAIN =
  'Nothing was saved, because this version is out of date. Load the page again, or update the app, then try again.';

const writeSchema = z.object({
  weight_grams: z.int().max(50_000),
  is_clothed: z.boolean().nullable(),
  side: z.enum(['left', 'right']),
  amounts: z.object({ left_ml: z.int() }),
});

const WRITE = { weight_grams: 3400, is_clothed: null, side: 'left', amounts: { left_ml: 1 } };

const refusalOf = (body: unknown) => () => parseBody(writeSchema, body);

test('a field that was not sent asks the caregiver to load again, whatever its kind', () => {
  for (const left_out of ['weight_grams', 'is_clothed', 'side', 'amounts']) {
    const body = Object.fromEntries(Object.entries(WRITE).filter(([name]) => name !== left_out));
    assert.throws(refusalOf(body), { status: 400, message: LOAD_AGAIN });
  }
  assert.throws(refusalOf({ ...WRITE, amounts: {} }), { message: LOAD_AGAIN });
});

test('a field left out is found behind another that is wrong', () => {
  const body = { weight_grams: 90_000, side: 'left', amounts: { left_ml: 1 } };
  assert.throws(refusalOf(body), { message: LOAD_AGAIN });
});

test('a value that was sent and is wrong is still named', () => {
  assert.throws(refusalOf({ ...WRITE, weight_grams: 90_000 }), /^Error: weight_grams: /);
  assert.throws(refusalOf({ ...WRITE, is_clothed: 'yes' }), /^Error: is_clothed: /);
  assert.throws(refusalOf({ ...WRITE, amounts: null }), /^Error: amounts: /);
});

test('a body that is no object is not taken for an old page', () => {
  assert.throws(refusalOf(undefined), (error: Error) => error.message !== LOAD_AGAIN);
});

test('a rule of our own about a field that may be left out keeps its words', () => {
  const schema = z
    .object({ note: z.string().optional() })
    .refine(({ note }) => note !== undefined, { path: ['note'], message: 'Write a note' });
  assert.throws(() => parseBody(schema, {}), { message: 'note: Write a note' });
});
