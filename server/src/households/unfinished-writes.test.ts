import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { TOKEN_LIFETIMES_SECS } from '../auth/index.ts';
import { addCaregiver, mailedToken, type TestCaregiver } from '../testing/caregivers.ts';
import {
  addBaby,
  breastFeeding,
  breastTimer,
  feedingSchedule,
  pumpingTimer,
  TEST_NOW_MS,
  weighIn,
  wetDiaper,
} from '../testing/entries.ts';
import { ADAS_CLAIMS, signInWithGoogle, standInGoogle } from '../testing/google.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

interface WriteCase {
  name: string;
  /** The write that fails, after others have been made. */
  failing_write: RegExp;
  /** Makes what the request needs, and returns the request. */
  prepare(caregivers: {
    server: TestServer;
    ada: TestCaregiver;
    bob: TestCaregiver;
  }): Promise<() => Promise<Response>>;
}

const CASES: WriteCase[] = [
  {
    name: 'inviting, which clears expired invitations,',
    failing_write: /^INSERT INTO invitations/,
    async prepare({ server, ada }) {
      const invite = (email: string) => ada.api('POST', '/household/invitations', { email });
      await invite('eve@example.test');
      server.clock.advance(TOKEN_LIFETIMES_SECS.invitation * 1000);
      return () => invite('cal@example.test');
    },
  },
  {
    name: 'accepting an invitation',
    failing_write: /^DELETE FROM invitations WHERE token_hash/,
    async prepare({ server, ada }) {
      const eve = addCaregiver(server, 'eve@example.test');
      await ada.api('POST', '/household/invitations', { email: eve.email });
      const body = {
        token: mailedToken(server, eve.email),
        is_household_deletion_confirmed: true,
      };
      return () => eve.api('POST', '/invitations/accept', body);
    },
  },
  {
    name: 'leaving a household',
    failing_write: /^DELETE FROM households/,
    prepare:
      async ({ bob }) =>
      () =>
        bob.api('POST', '/household/leave'),
  },
  {
    name: 'removing a caregiver',
    failing_write: /^DELETE FROM households/,
    prepare:
      async ({ ada, bob }) =>
      () =>
        ada.api('DELETE', `/household/caregivers/${bob.id}`),
  },
  {
    name: 'handing a household over',
    failing_write: /^DELETE FROM invitations/,
    prepare:
      async ({ ada, bob }) =>
      () =>
        ada.api('PUT', '/household/owner', { caregiver_id: bob.id }),
  },
  {
    name: 'deleting an account',
    failing_write: /^DELETE FROM sign_ups WHERE email/,
    prepare:
      async ({ bob }) =>
      () =>
        bob.api('DELETE', '/account'),
  },
  {
    name: 'confirming a sign-up',
    failing_write: /^DELETE FROM sign_ups WHERE email/,
    async prepare({ server }) {
      const email = 'eve@example.test';
      const body = { email, password: 'eve-password-1' };
      await server.api('POST', '/sign-up', { body });
      const token = mailedToken(server, email);
      return () => server.api('POST', '/sign-up/confirm', { body: { token } });
    },
  },
  {
    name: 'signing up with Google',
    failing_write: /^INSERT INTO sessions/,
    async prepare({ server }) {
      const [{ email }, password] = [ADAS_CLAIMS, 'ada-password-1'];
      await server.api('POST', '/sign-up', { body: { email, password } });
      return () => signInWithGoogle(server);
    },
  },
  {
    name: 'joining an account with Google',
    failing_write: /^INSERT INTO sessions/,
    async prepare({ server }) {
      addCaregiver(server, ADAS_CLAIMS.email);
      return () => signInWithGoogle(server);
    },
  },
  {
    name: 'resetting a password',
    failing_write: /^DELETE FROM sessions WHERE caregiver_id/,
    async prepare({ server, ada }) {
      await server.api('POST', '/password-reset', { body: { email: ada.email } });
      const body = { token: mailedToken(server, ada.email), password: 'new-password' };
      return () => server.api('POST', '/password-reset/confirm', { body });
    },
  },
  {
    name: 'deleting a baby',
    failing_write: /^DELETE FROM breast_timers/,
    async prepare({ ada }) {
      const baby_id = await addBaby(ada);
      await ada.api('PUT', `/feedings/${randomUUID()}`, breastFeeding(baby_id));
      await ada.api('PUT', `/diapers/${randomUUID()}`, wetDiaper(baby_id));
      await ada.api('PUT', `/weigh-ins/${randomUUID()}`, weighIn(baby_id));
      await ada.api('PUT', `/breast-timers/${randomUUID()}`, breastTimer(baby_id));
      await ada.api('PUT', `/feeding-schedules/${baby_id}`, feedingSchedule());
      return () => ada.api('DELETE', `/babies/${baby_id}?updated_at_ms=${TEST_NOW_MS + 1000}`);
    },
  },
  {
    name: 'stopping a breast timer',
    failing_write: /^DELETE FROM breast_timers/,
    async prepare({ ada }) {
      const path = `/breast-timers/${randomUUID()}`;
      await ada.api('PUT', path, breastTimer(await addBaby(ada)));
      return () => ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
    },
  },
  {
    name: 'stopping a pumping timer',
    failing_write: /^DELETE FROM pumping_timers/,
    async prepare({ ada }) {
      const path = `/pumping-timers/${randomUUID()}`;
      await ada.api('PUT', path, pumpingTimer());
      return () => ada.api('PUT', `${path}/stop`, { stopped_at_ms: TEST_NOW_MS + 1000 });
    },
  },
];

function everyRow({ database }: TestServer) {
  const tables = database.all("SELECT name FROM sqlite_schema WHERE type = 'table'");
  return tables.map(({ name }) => [name, database.all(`SELECT * FROM ${String(name)}`)]);
}

for (const { name, failing_write, prepare } of CASES) {
  test(`${name} leaves nothing half-done when a write fails`, async (t) => {
    const server = await startTestServer({ google: standInGoogle() });
    t.after(server.stop);
    const ada = addCaregiver(server, 'ada@example.test');
    const bob = addCaregiver(server, 'bob@example.test', ada.household_id);
    const send = await prepare({ server, ada, bob });
    const before = everyRow(server);
    server.database.interrupt(failing_write, () => {
      throw new Error('the disk is full');
    });

    assert.equal((await send()).status, 500);

    assert.match(String(server.logged_errors[0]), /the disk is full/);
    assert.deepEqual(everyRow(server), before);
  });
}
