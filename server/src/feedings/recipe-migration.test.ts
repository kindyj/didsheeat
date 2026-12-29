import assert from 'node:assert/strict';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from '../migrations.ts';
import type { Database } from '../ports/index.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';

const MIGRATIONS_BEFORE_RECIPES = 11;
const RECIPE_COLUMNS = { recipe_milk_volume_ml: null, recipe_formula_scoops: null };

/** Rows in households, caregivers, babies, feedings and pumpings, and in no other table. */
const ROWS_BEFORE_RECIPES = `
  INSERT INTO households VALUES ('h', 'us', 1);
  INSERT INTO caregivers VALUES ('c', 'h', 'ada@example.com', 'hash', 1, 1);
  INSERT INTO babies (household_id, id, updated_at_ms, change_number, name, created_at_ms)
    VALUES ('h', 'b', 1, 1, 'Test Baby', 1);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, note, method, contents, volume_ml, is_from_freezer)
    VALUES ('h', 'e', 'b', 1, 1, 'c', 1, -300, 'a note', 'bottle', 'fortified_breast_milk', 90, 1);
  INSERT INTO feedings (household_id, id, baby_id, updated_at_ms, change_number, is_deleted)
    VALUES ('h', 'deleted', 'b', 1, 2, 1);
  INSERT INTO pumpings (household_id, id, updated_at_ms, change_number, caregiver_id,
      occurred_at_ms, utc_offset_mins, left_volume_ml, frozen_volume_ml, duration_secs)
    VALUES ('h', 'e', 1, 1, 'c', 1, 0, 100, 80, 60);`;

function databaseBeforeRecipes() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_RECIPES));
  database.exec(ROWS_BEFORE_RECIPES);
  return database;
}

const migrateToRecipes = (database: Database) =>
  migrate(database, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_RECIPES + 1));

const schemaOf = (database: Database) =>
  database
    .all('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name')
    .map((row) => ({ ...row }));

function everyRow(database: Database) {
  const tables = database.all("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name");
  return Object.fromEntries(
    tables.map(({ name }) => [
      String(name),
      database.all(`SELECT * FROM ${String(name)}`).map((row) => ({ ...row })),
    ]),
  );
}

test('every row saved before is kept, and no feeding or household gets a recipe', () => {
  const database = databaseBeforeRecipes();
  const before = everyRow(database);
  migrateToRecipes(database);
  assert.equal(before.feedings?.length, 2);
  assert.deepEqual(everyRow(database), {
    ...before,
    feedings: before.feedings.map((row) => ({ ...row, ...RECIPE_COLUMNS })),
    fortified_recipes: [],
  });
});

test('a database in use ends with the schema of a fresh one', () => {
  const database = databaseBeforeRecipes();
  migrateToRecipes(database);
  const fresh = openSqliteDatabase(':memory:');
  migrate(fresh, MIGRATIONS.slice(0, MIGRATIONS_BEFORE_RECIPES + 1));
  assert.deepEqual(schemaOf(database), schemaOf(fresh));
});

test('a migration that fails at its end leaves the earlier version whole', () => {
  const database = databaseBeforeRecipes();
  const before = [schemaOf(database), everyRow(database)];
  const migration = MIGRATIONS[MIGRATIONS_BEFORE_RECIPES];
  const failing = `${migration}; INSERT INTO nowhere VALUES (1);`;
  const earlier = MIGRATIONS.slice(0, MIGRATIONS_BEFORE_RECIPES);

  assert.throws(() => migrate(database, [...earlier, failing]), /nowhere/);

  assert.deepEqual([schemaOf(database), everyRow(database)], before);
  assert.equal(database.get('PRAGMA user_version')?.user_version, MIGRATIONS_BEFORE_RECIPES);
  migrateToRecipes(database);
  assert.equal(database.get('PRAGMA user_version')?.user_version, MIGRATIONS_BEFORE_RECIPES + 1);
});

test('a marker holds no recipe, and a household has one recipe above nothing', () => {
  const database = databaseBeforeRecipes();
  migrateToRecipes(database);
  for (const column of Object.keys(RECIPE_COLUMNS)) {
    const fill = (id: string) => () =>
      database.run(`UPDATE feedings SET ${column} = 2 WHERE id = ?`, id);
    assert.doesNotThrow(fill('e'));
    assert.throws(fill('deleted'), /CHECK/);
  }
  const add = (household_id: string, milk_volume_ml: number, formula_scoops: number) => () =>
    database.run(
      'INSERT INTO fortified_recipes VALUES (?, ?, ?, 1)',
      ...[household_id, milk_volume_ml, formula_scoops],
    );
  assert.throws(add('h', 0, 2), /CHECK/);
  assert.throws(add('h', 89, 0), /CHECK/);
  assert.throws(add('nobody', 89, 2), /FOREIGN KEY/);
  assert.doesNotThrow(add('h', 89, 2));
  assert.throws(add('h', 60, 1), /UNIQUE/);
});
