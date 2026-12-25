import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { shutDownWhenTold } from './shutdown.ts';
import { startTestServer } from './testing/test-server.ts';

const SIGN_UP = { email: 'parent@example.com', password: 'a long enough password' };
const FAR_OFF_MS = 60_000;

/** The app with one sign-up in progress, waiting until the test lets its mail go. */
async function appWithRequestInProgress(
  t: TestContext,
  limit_ms: number,
  backups_stopped = Promise.resolve(),
) {
  const mail_started = Promise.withResolvers<void>();
  const mail_sent = Promise.withResolvers<void>();
  const app = await startTestServer({
    mail: {
      send() {
        mail_started.resolve();
        return mail_sent.promise;
      },
    },
  });
  t.after(() => app.stop());
  // So that a connection left open after its answer would hold up the exit.
  app.server.keepAliveTimeout = FAR_OFF_MS;

  const events: string[] = [];
  const exit_asked = Promise.withResolvers<number>();
  let tellToStop = () => {};
  shutDownWhenTold({
    server: app.server,
    database: { close: () => events.push('database closed') },
    after_answer: app.after_answer,
    backups: {
      stop() {
        events.push('backups told to stop');
        return backups_stopped;
      },
    },
    log_error: (error) => app.logged_errors.push(error),
    onStop: (stop) => (tellToStop = stop),
    exit: (code) => {
      events.push('exit asked');
      exit_asked.resolve(code);
    },
    limit_ms,
  });

  const reply = app.api('POST', '/sign-up', { body: SIGN_UP });
  // Marked as looked at, since one test sees it fail only after the exit.
  reply.catch(() => {});
  await mail_started.promise;

  return {
    app,
    events,
    reply,
    exit_code: exit_asked.promise,
    letRequestFinish: () => mail_sent.resolve(),
    tellToStop: () => tellToStop(),
  };
}

test('told to stop, the server finishes the request in progress and takes no more', async (t) => {
  const running = await appWithRequestInProgress(t, FAR_OFF_MS);

  running.tellToStop();
  await assert.rejects(running.app.api('GET', '/health'));
  assert.deepEqual(running.events, ['backups told to stop']);

  running.letRequestFinish();
  assert.equal((await running.reply).status, 204);
  assert.equal(await running.exit_code, 0);
  assert.deepEqual(running.events, ['backups told to stop', 'database closed', 'exit asked']);
});

test('a request that outlasts the time limit is cut off, and the server still exits', async (t) => {
  const running = await appWithRequestInProgress(t, 50);

  running.tellToStop();

  assert.equal(await running.exit_code, 0);
  await assert.rejects(running.reply);
  assert.deepEqual(running.events, ['backups told to stop', 'database closed', 'exit asked']);
});

test('told to stop twice, the server closes and exits once', async (t) => {
  const running = await appWithRequestInProgress(t, FAR_OFF_MS);

  running.tellToStop();
  running.tellToStop();
  running.letRequestFinish();
  await running.exit_code;

  assert.deepEqual(running.events, ['backups told to stop', 'database closed', 'exit asked']);
});

test('the database stays open until a backup under way has stopped', async (t) => {
  const backup_stopped = Promise.withResolvers<void>();
  const running = await appWithRequestInProgress(t, FAR_OFF_MS, backup_stopped.promise);

  running.letRequestFinish();
  await running.reply;
  running.tellToStop();
  await new Promise((resolve) => running.app.server.once('close', resolve));
  await new Promise(setImmediate);
  assert.deepEqual(running.events, ['backups told to stop']);

  backup_stopped.resolve();
  await running.exit_code;
  assert.deepEqual(running.events, ['backups told to stop', 'database closed', 'exit asked']);
});
