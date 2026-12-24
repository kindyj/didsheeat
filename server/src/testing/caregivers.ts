import assert from 'node:assert/strict';

import { createCaregiver, startSession } from '../auth/index.ts';
import type { TestServer } from './test-server.ts';

export type TestCaregiver = ReturnType<typeof addCaregiver>;

/**
 * A signed-in caregiver who owns a household of their own, or an ordinary one in `household_id`. Each
 * joins a second after the one before. Their password is not usable: a test of signing in goes through the routes.
 */
export function addCaregiver(server: TestServer, email: string, household_id?: string) {
  const { database, clock } = server;
  clock.advance(1000);
  const now_ms = clock.now().getTime();
  const caregiver = createCaregiver(database, { email, password_hash: 'unusable', now_ms });
  if (household_id !== undefined) {
    database.run(
      'UPDATE caregivers SET household_id = ?, is_owner = 0 WHERE id = ?',
      ...[household_id, caregiver.id],
    );
    database.run('DELETE FROM households WHERE id = ?', caregiver.household_id);
  }
  const { token } = startSession(database, { caregiver_id: caregiver.id, now_ms });
  return {
    id: caregiver.id,
    email,
    household_id: household_id ?? caregiver.household_id,
    token,
    api: (method: string, path: string, body?: unknown) =>
      server.api(method, path, { token, body }),
  };
}

/** Makes another caregiver the owner of the household, as its owner does. */
export async function handOver(owner: TestCaregiver, { id }: TestCaregiver): Promise<void> {
  const response = await owner.api('PUT', '/household/owner', { caregiver_id: id });
  assert.equal(response.status, 200);
}

/** The token in the link of the newest message to an address. */
export function mailedToken({ mail }: TestServer, email: string): string {
  const message = mail.sent.findLast(({ to }) => to === email);
  const token = /#token=(\S+)/.exec(message?.text ?? '')?.[1];
  assert.ok(token, `a link sent to ${email}`);
  return token;
}
