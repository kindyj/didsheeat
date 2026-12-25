// A restore that was cut off, is run again, or meets something else at work on the same files.
import assert from 'node:assert/strict';
import { existsSync, type RmOptions } from 'node:fs';
import files, { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';

import type { Clock } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { backedUpServer } from '../testing/backed-up-server.ts';
import { everythingInFile, withoutTokens } from '../testing/backups.ts';

const stampOf = (clock: Clock) => clock.now().toISOString().replace(/\D/g, '');

/** Opens databases as ever, and does `work` just before the first copy is made. */
function openingWith(work: () => Promise<unknown>) {
  let is_done = false;
  return (path: string) => {
    const database = openSqliteDatabase(path);
    const copyTo = async (copy_path: string) => {
      if (!is_done) {
        is_done = true;
        await work();
      }
      await database.copyTo(copy_path);
    };
    return { ...database, copyTo };
  };
}

test('when the old files cannot all be moved, they are put back', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(database_path, 'the old one');
  await writeFile(`${database_path}-journal`, 'its journal');
  const stamp = stampOf(clock);
  await mkdir(`${database_path}.replaced-${stamp}-journal`);

  await assert.rejects(restore({ database_path, may_replace: true }), /could not be replaced/);

  assert.equal(await readFile(database_path, 'utf8'), 'the old one');
  assert.equal(await readFile(`${database_path}-journal`, 'utf8'), 'its journal');
  assert.equal(existsSync(`${database_path}.replaced-${stamp}`), false);
});

test('a run after one that was cut off keeps the old file and its journal together', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(`${database_path}.replaced-20260101000000000`, 'the old one');
  await writeFile(`${database_path}.restoring-20260101000000000`, 'the new one');
  await writeFile(`${database_path}-journal`, 'its journal');

  const { kept_path } = await restore({ database_path, may_replace: true });

  assert.equal(kept_path, `${database_path}.replaced-20260101000000000`);
  assert.equal(await readFile(`${kept_path}`, 'utf8'), 'the old one');
  assert.equal(await readFile(`${kept_path}-journal`, 'utf8'), 'its journal');
  assert.equal(existsSync(`${database_path}.restoring-20260101000000000`), false);
});

test('while files of earlier restores are kept, it names them all and asks which to go on with', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await restore({ database_path });
  await rm(`${database_path}.nothing-before-${stampOf(clock)}`);
  const restored = await readFile(database_path);
  const older = `${database_path}.replaced-20250101000000000`;
  const newer = `${database_path}.replaced-20260101123456789`;
  for (const path of [older, newer]) await writeFile(path, path);

  for (const keep_path of [undefined, join(folder, 'another.db')]) {
    await assert.rejects(
      restore({ database_path, may_replace: true, keep_path }),
      ({ message }) => {
        assert.ok(message.indexOf(older) < message.indexOf(newer));
        assert.match(
          message,
          /replaced-20260101123456789 {2}\(replaced at 2026-01-01 12:34:56 UTC\)/,
        );
        assert.match(message, /--replace --keep/);
        return true;
      },
    );
  }
  assert.deepEqual(await readFile(database_path), restored);

  const { kept_path, known_since, set_aside_path } = await restore({
    ...{ database_path, may_replace: true, keep_path: newer },
  });
  assert.equal(kept_path, newer);
  assert.equal(known_since, '2026-01-01 12:34:56 UTC');
  assert.equal(set_aside_path, `${database_path}.set-aside-${stampOf(clock)}`);
  for (const path of [older, newer]) assert.equal(await readFile(path, 'utf8'), path);
  assert.deepEqual(await readFile(`${database_path}.set-aside-${stampOf(clock)}`), restored);
});

for (const last of ['replaced', 'set-aside']) {
  for (const was_cut_off of [true, false]) {
    test(`a journal beside a ${last} file goes to it if that run was cut off: ${was_cut_off}`, async (t) => {
      const { folder, clock, restore } = await backedUpServer(t);
      const database_path = join(folder, 'closed.db');
      const keep_path = `${database_path}.replaced-20260101000000000`;
      await writeFile(keep_path, 'the old one');
      const stamp = `2026010${last === 'replaced' ? 1 : 2}000000000`;
      const last_path = `${database_path}.${last}-${stamp}`;
      await writeFile(last_path, 'the last one');
      await writeFile(`${database_path}-journal`, 'its journal');
      if (was_cut_off) await writeFile(`${database_path}.restoring-${stamp}`, 'the new one');

      const { kept_path } = await restore({ database_path, may_replace: true, keep_path });

      assert.equal(kept_path, keep_path);
      const path = was_cut_off ? last_path : `${database_path}.set-aside-${stampOf(clock)}`;
      assert.equal(await readFile(`${path}-journal`, 'utf8'), 'its journal');
    });
  }
}

test('a journal without its database is moved aside, and not called the old file', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(`${database_path}-journal`, 'a journal');
  const { kept_path } = await restore({ database_path, may_replace: true });
  assert.equal(kept_path, undefined);
  assert.equal(existsSync(`${database_path}-journal`), false);
});

test('after a failed swap nothing says that there was no database', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(`${database_path}-journal`, 'a journal');
  await mkdir(`${database_path}.set-aside-${stampOf(clock)}-journal`);
  await assert.rejects(restore({ database_path, may_replace: true }), /could not be replaced/);
  assert.equal(existsSync(`${database_path}.nothing-before-${stampOf(clock)}`), false);
  assert.equal(await readFile(`${database_path}-journal`, 'utf8'), 'a journal');
});

test('a scratch folder that cannot be deleted is named, and the restore still counts', async (t) => {
  const { folder, restore, at_backup } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  const { rm: deleteFile } = files;
  let scratch_path = '';
  t.mock.method(files, 'rm', (path: string, options?: RmOptions) => {
    if (!path.includes('didsheeat-restore-')) return deleteFile(path, options);
    scratch_path = path;
    return Promise.reject(new Error(`no leave to delete ${path}`));
  });
  syncBuiltinESMExports();
  t.after(async () => {
    files.rm = deleteFile;
    syncBuiltinESMExports();
    await deleteFile(scratch_path, { recursive: true });
  });
  const { not_deleted } = await restore({ database_path });
  assert.deepEqual(not_deleted, [`no leave to delete ${scratch_path}`]);
  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
});

test('files are put back in reverse, the database itself last', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  for (const ending of ['', '-journal', '-wal']) await writeFile(database_path + ending, ending);
  await mkdir(`${database_path}.replaced-${stampOf(clock)}-wal`);
  const { rename } = files;
  const moved_to: string[] = [];
  t.mock.method(files, 'rename', (from: string, to: string) => {
    moved_to.push(to);
    return rename(from, to);
  });
  syncBuiltinESMExports();
  t.after(() => {
    files.rename = rename;
    syncBuiltinESMExports();
  });
  await assert.rejects(restore({ database_path, may_replace: true }), /could not be replaced/);
  assert.deepEqual(moved_to.slice(2), [`${database_path}-journal`, database_path]);
});

test('a second restore into the same file is refused while one is under way', async (t) => {
  const { folder, restore, at_backup } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  await writeFile(database_path, 'the old one');
  let was_refused = false;
  const openDatabase = openingWith(async () => {
    await assert.rejects(restore({ database_path, may_replace: true }), ({ message }) => {
      assert.match(message, /^Another restore began at \d{4}-.+ and has not ended/);
      return message.includes(`${database_path}.restore-lock`);
    });
    was_refused = true;
  });

  const { kept_path } = await restore({ database_path, may_replace: true, openDatabase });

  assert.ok(was_refused);
  assert.equal(await readFile(`${kept_path}`, 'utf8'), 'the old one');
  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
  assert.equal(existsSync(`${database_path}.restore-lock`), false);
});

for (const ending of ['', '-journal', '.replaced-20260101000000000', '.restore-lock']) {
  test(`nothing is replaced when closed.db${ending} changes while the copy is made`, async (t) => {
    const { folder, restore } = await backedUpServer(t);
    const database_path = join(folder, 'closed.db');
    await writeFile(database_path, 'the old one');
    const openDatabase = openingWith(() => writeFile(database_path + ending, 'something else'));
    await assert.rejects(
      restore({ database_path, may_replace: true, openDatabase }),
      /changed meanwhile/,
    );
    const text = await readFile(database_path, 'utf8');
    assert.equal(text, ending === '' ? 'something else' : 'the old one');
    const names = await readdir(folder);
    assert.deepEqual(
      names.filter((name) => name.includes('.restor')),
      [],
    );
  });
}

test('what cannot be deleted afterwards is named, and the restore still counts', async (t) => {
  const { folder, restore, at_backup } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  const in_the_way = `${database_path}.restoring-20260101000000000`;
  await mkdir(in_the_way);
  const { not_deleted } = await restore({ database_path });
  assert.equal(not_deleted.length, 1);
  assert.ok(not_deleted[0]?.startsWith(in_the_way));
  assert.deepEqual(everythingInFile(database_path), withoutTokens(at_backup));
});

test('that there was no database before is remembered, and no restored file is called one', async (t) => {
  const { folder, clock, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  let first_time = '';
  for (const run of [1, 2, 3]) {
    const { kept_path, known_since, set_aside_path } = await restore({
      ...{ database_path, may_replace: true },
    });
    first_time ||= known_since;
    assert.equal(kept_path, undefined, `run ${run}`);
    assert.equal(known_since, first_time);
    assert.equal(set_aside_path !== undefined, run > 1);
    clock.advance(1000);
  }
  const names = (await readdir(folder)).filter((name) => name.startsWith('closed.db.'));
  assert.deepEqual(
    names.map((name) => name.replace(/\d+$/, '')),
    ['closed.db.nothing-before-', 'closed.db.set-aside-', 'closed.db.set-aside-'],
  );
});

test('with a kept file and a sign that there was none, it asks, and takes either', async (t) => {
  const { folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  const marker = `${database_path}.nothing-before-20260101000000000`;
  const kept = `${database_path}.replaced-20260102000000000`;
  for (const path of [marker, kept]) await writeFile(path, '');
  const goOn = (keep_path?: string) => restore({ database_path, may_replace: true, keep_path });
  await assert.rejects(goOn(), /nothing-before-\d+ {2}\(there was no database at 2026-01-01/);
  assert.equal((await goOn(marker)).kept_path, undefined);
  assert.equal((await goOn(kept)).kept_path, kept);
});

test('a database with sessions, or that cannot be read, is not taken for a restored one', async (t) => {
  const { database, folder, restore } = await backedUpServer(t);
  const database_path = join(folder, 'closed.db');
  const spoiled = {
    'does not look like a restored one': () => database.copyTo(database_path),
    'closed.db-journal\n.+-wal\n.+-shm\nSQLite says: file is not a database': () =>
      writeFile(database_path, 'not a database at all'),
  };
  for (const kind of ['replaced', 'nothing-before']) {
    const keep_path = `${database_path}.${kind}-20260101000000000`;
    await writeFile(keep_path, '');
    for (const [reason, spoil] of Object.entries(spoiled)) {
      await spoil();
      const before = await readFile(database_path);
      await assert.rejects(
        restore({ database_path, may_replace: true, keep_path }),
        new RegExp(reason),
      );
      assert.deepEqual(await readFile(database_path), before);
      await rm(database_path);
    }
    await rm(keep_path);
  }
});
