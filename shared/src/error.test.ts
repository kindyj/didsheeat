import assert from 'node:assert/strict';
import { test } from 'node:test';

import { errorReplySchema } from './index.ts';

test('an error reply carries its words', () => {
  assert.deepEqual(errorReplySchema.parse({ error: 'Not found.' }), { error: 'Not found.' });
  assert.equal(errorReplySchema.safeParse({ message: 'Not found.' }).success, false);
});
