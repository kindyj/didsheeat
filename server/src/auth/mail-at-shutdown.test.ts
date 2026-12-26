import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';

import { shutDownWhenTold } from '../shutdown.ts';
import { addCaregiver } from '../testing/caregivers.ts';
import { ADAS_CLAIMS, signInWithGoogle, standInGoogle } from '../testing/google.ts';
import { startTestServer } from '../testing/test-server.ts';

const EMAIL = ADAS_CLAIMS.email;
const FAR_OFF_MS = 60_000;
const SOON_MS = 50;
const CUT_OFF = /Stopped before the work started after an answer had finished: 1 left/;

/** The app with a caregiver, and mail that is sent only when the test says so. */
async function appWithSlowMail(t: TestContext, limit_ms: number, google = standInGoogle()) {
  const events: string[] = [];
  const sends: PromiseWithResolvers<void>[] = [];
  const app = await startTestServer({
    google,
    mail: {
      async send() {
        const send = Promise.withResolvers<void>();
        sends.push(send);
        await send.promise;
        events.push('mail sent');
      },
    },
  });
  t.after(() => app.stop());
  addCaregiver(app, EMAIL);

  const exit_asked = Promise.withResolvers<number>();
  let tellToStop = () => {};
  shutDownWhenTold({
    server: app.server,
    database: { close: () => events.push('database closed') },
    after_answer: app.after_answer,
    backups: { stop: async () => {} },
    log: () => {},
    log_error: (error) => app.logged_errors.push(error),
    onStop: (stop) => (tellToStop = stop),
    exit: (code) => {
      events.push('exit asked');
      exit_asked.resolve(code);
    },
    limit_ms,
  });

  return {
    app,
    events,
    sends,
    exit_code: exit_asked.promise,
    async askForReset() {
      const response = await app.api('POST', '/password-reset', { body: { email: EMAIL } });
      assert.equal(response.status, 204);
    },
    tellToStop: () => tellToStop(),
    /** Stops, and waits until every connection has gone. */
    async stopAndDisconnect() {
      tellToStop();
      await once(app.server, 'close');
    },
  };
}

test('told to stop, the server exits only after every mail being sent has gone', async (t) => {
  const running = await appWithSlowMail(t, FAR_OFF_MS);
  await running.askForReset();
  await running.askForReset();

  await running.stopAndDisconnect();
  assert.deepEqual(running.events, []);

  running.sends[0]?.resolve();
  await new Promise(setImmediate);
  assert.deepEqual(running.events, ['mail sent']);

  running.sends[1]?.resolve();
  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['mail sent', 'mail sent', 'database closed', 'exit asked']);
  assert.deepEqual(running.app.logged_errors, []);
});

test('told to stop, the server waits for the notice of a Google sign-in being added', async (t) => {
  const running = await appWithSlowMail(t, FAR_OFF_MS);
  assert.equal((await signInWithGoogle(running.app)).status, 200);
  assert.equal(running.sends.length, 1);

  await running.stopAndDisconnect();
  assert.deepEqual(running.events, []);

  running.sends[0]?.resolve();
  await running.exit_code;
  assert.deepEqual(running.events, ['mail sent', 'database closed', 'exit asked']);
});

test('a mail started by a request still in progress at the stop is waited for', async (t) => {
  const google = standInGoogle();
  const code_asked = Promise.withResolvers<void>();
  const code_released = Promise.withResolvers<void>();
  const exchangeCode = google.exchangeCode;
  google.exchangeCode = async (grant) => {
    code_asked.resolve();
    await code_released.promise;
    return exchangeCode(grant);
  };
  const running = await appWithSlowMail(t, FAR_OFF_MS, google);
  const signing_in = signInWithGoogle(running.app);
  await code_asked.promise;

  running.tellToStop();
  const disconnected = once(running.app.server, 'close');
  code_released.resolve();
  assert.equal((await signing_in).status, 200);
  assert.equal(running.sends.length, 1);
  await disconnected;
  await new Promise(setImmediate);
  assert.deepEqual(running.events, []);

  running.sends[0]?.resolve();
  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['mail sent', 'database closed', 'exit asked']);
  assert.deepEqual(running.app.logged_errors, []);
});

test('a send that outlasts the time limit is cut off and logged', async (t) => {
  const running = await appWithSlowMail(t, SOON_MS);
  await running.askForReset();

  running.tellToStop();

  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['database closed', 'exit asked']);
  assert.equal(running.app.logged_errors.length, 1);
  assert.match(String(running.app.logged_errors[0]), CUT_OFF);
});

test('a send has no more time than the requests in progress', async (t) => {
  const running = await appWithSlowMail(t, FAR_OFF_MS);
  await running.askForReset();
  // A sign-up is answered only once its mail has gone, so this request stays in progress.
  const body = { email: 'grace@example.com', password: 'a long enough password' };
  const sign_up = assert.rejects(running.app.api('POST', '/sign-up', { body }));
  while (running.sends.length < 2) await new Promise(setImmediate);

  t.mock.timers.enable({ apis: ['setTimeout'] });
  running.tellToStop();
  t.mock.timers.tick(FAR_OFF_MS);

  await sign_up;
  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['database closed', 'exit asked']);
});

test('a send that fails while the server is stopping is logged, and the server exits', async (t) => {
  const running = await appWithSlowMail(t, FAR_OFF_MS);
  await running.askForReset();

  await running.stopAndDisconnect();
  running.sends[0]?.reject(new Error('mail is down'));

  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['database closed', 'exit asked']);
  assert.equal(running.app.logged_errors.length, 1);
  assert.match(String(running.app.logged_errors[0]), /mail is down/);
});

test('a mail sent before the server was told to stop is not waited for again', async (t) => {
  const running = await appWithSlowMail(t, FAR_OFF_MS);
  await running.askForReset();
  running.sends[0]?.resolve();
  await new Promise(setImmediate);

  running.tellToStop();

  await running.exit_code;
  assert.deepEqual(running.events, ['mail sent', 'database closed', 'exit asked']);
  assert.deepEqual(running.app.logged_errors, []);
});
