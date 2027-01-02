import { z } from 'zod';

import {
  ACCOUNTS_AND_HOUSEHOLDS,
  BABIES_AND_FEEDINGS,
  DIAPERS_PUMPINGS_AND_WEIGH_INS,
} from './first-migrations.ts';
import type { Database } from './ports/index.ts';

/** A caregiver's Google account, by the id Google gives it. Nothing else of it is kept but the address. */
const GOOGLE_IDENTITIES = `
  CREATE TABLE google_identities (
    google_account_id TEXT PRIMARY KEY,
    caregiver_id TEXT NOT NULL UNIQUE REFERENCES caregivers (id) ON DELETE CASCADE
  ) STRICT;
`;

/**
 * One owner for each household: the longest-standing caregiver of those there are. The index allows
 * no second one. Only an owner invites, so an invitation another caregiver sent ends.
 */
const HOUSEHOLD_OWNERS = `
  ALTER TABLE caregivers
    ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0 CHECK (is_owner IN (0, 1));
  UPDATE caregivers SET is_owner = 1 WHERE id = (
    SELECT id FROM caregivers AS housemates
    WHERE housemates.household_id = caregivers.household_id
    ORDER BY joined_at_ms, id LIMIT 1
  );
  CREATE UNIQUE INDEX caregivers_by_owned_household ON caregivers (household_id)
    WHERE is_owner = 1;
  DELETE FROM invitations
    WHERE invited_by_caregiver_id NOT IN (SELECT id FROM caregivers WHERE is_owner = 1);
`;

/**
 * A deleted baby leaves a marker, as a deleted entry does, and changes to babies are numbered as
 * changes to entries are. The babies there already are numbered in the order they were added. The
 * table is rebuilt because a marker has no name, which the column did not allow.
 */
const BABY_MARKERS = `
  CREATE TABLE new_babies (
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    change_number INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    name TEXT,
    date_of_birth TEXT,
    created_at_ms INTEGER,
    PRIMARY KEY (household_id, id),
    CHECK (
      CASE is_deleted
        WHEN 0 THEN name IS NOT NULL AND created_at_ms IS NOT NULL
        ELSE COALESCE(name, date_of_birth, created_at_ms) IS NULL
      END
    )
  ) STRICT;
  INSERT INTO new_babies
      (household_id, id, updated_at_ms, change_number, name, date_of_birth, created_at_ms)
    SELECT household_id, id, updated_at_ms,
      ROW_NUMBER() OVER (PARTITION BY household_id ORDER BY created_at_ms, id),
      name, date_of_birth, created_at_ms
    FROM babies;
  DROP TABLE babies;
  ALTER TABLE new_babies RENAME TO babies;
  CREATE UNIQUE INDEX babies_by_change ON babies (household_id, change_number);
`;

/**
 * A baby has one feeding schedule at most, so its key is the baby's. The amount is the one at
 * `set_at_ms`: what it has risen to since is worked out for a caregiver's day and never written. The
 * weekdays are names with commas between them.
 */
const FEEDING_SCHEDULES = `
  CREATE TABLE feeding_schedules (
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    baby_id TEXT NOT NULL,
    volume_ml INTEGER NOT NULL,
    step_volume_ml INTEGER NOT NULL,
    step_weekdays TEXT NOT NULL,
    maximum_volume_ml INTEGER,
    is_paused INTEGER NOT NULL CHECK (is_paused IN (0, 1)),
    set_at_ms INTEGER NOT NULL,
    utc_offset_mins INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    PRIMARY KEY (household_id, baby_id),
    FOREIGN KEY (household_id, baby_id) REFERENCES babies (household_id, id) ON DELETE CASCADE
  ) STRICT;
`;

/** A schedule saved before there was a number of feedings has 8 a day. */
const FEEDINGS_PER_DAY = `
  ALTER TABLE feeding_schedules ADD COLUMN feedings_per_day INTEGER NOT NULL DEFAULT 8
    CHECK (feedings_per_day BETWEEN 1 AND 24);
`;

/**
 * Whether the baby was clothed. A weigh-in saved before has neither, and so has a marker, as its
 * contents are erased.
 */
const CLOTHED_WEIGH_INS = `
  ALTER TABLE weigh_ins ADD COLUMN is_clothed INTEGER
    CHECK (is_clothed IS NULL OR (is_clothed IN (0, 1) AND is_deleted = 0));
`;

/** A baby added before has none, and neither has a marker. The schemas in `shared/` list them. */
const BABY_SEX = `
  ALTER TABLE babies ADD COLUMN sex TEXT CHECK (sex IS NULL OR is_deleted = 0);
`;

/** A baby added before has none, and neither has a marker. */
const BABY_DUE_DATE = `
  ALTER TABLE babies ADD COLUMN due_date TEXT CHECK (due_date IS NULL OR is_deleted = 0);
`;

/**
 * A household has one recipe for fortified breast milk at most, and the default in `shared/` until it
 * sets one. A bottle keeps the recipe it was made by. One saved before has none, and neither has a
 * marker.
 */
const FORTIFIED_RECIPES = `
  CREATE TABLE fortified_recipes (
    household_id TEXT PRIMARY KEY NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    milk_volume_ml INTEGER NOT NULL CHECK (milk_volume_ml > 0),
    formula_scoops INTEGER NOT NULL CHECK (formula_scoops > 0),
    updated_at_ms INTEGER NOT NULL
  ) STRICT;
  ALTER TABLE feedings ADD COLUMN recipe_milk_volume_ml INTEGER
    CHECK (recipe_milk_volume_ml IS NULL OR is_deleted = 0);
  ALTER TABLE feedings ADD COLUMN recipe_formula_scoops INTEGER
    CHECK (recipe_formula_scoops IS NULL OR is_deleted = 0);
`;

/** Add to the end. A migration that has reached the live site is never edited or moved. */
export const MIGRATIONS = [
  ACCOUNTS_AND_HOUSEHOLDS,
  BABIES_AND_FEEDINGS,
  DIAPERS_PUMPINGS_AND_WEIGH_INS,
  GOOGLE_IDENTITIES,
  HOUSEHOLD_OWNERS,
  BABY_MARKERS,
  FEEDING_SCHEDULES,
  FEEDINGS_PER_DAY,
  CLOTHED_WEIGH_INS,
  BABY_SEX,
  BABY_DUE_DATE,
  FORTIFIED_RECIPES,
];

const versionRowSchema = z.object({ user_version: z.int() });

/**
 * Brings the database to the newest schema. Its `user_version` counts the migrations it has had, and
 * is read inside the transaction, so that of two processes starting together only one migrates.
 */
export function migrate(database: Database, migrations = MIGRATIONS): void {
  // With foreign keys on, dropping a table to rebuild it would delete every row that cascades from
  // it. They cannot be turned off inside a transaction. https://sqlite.org/lang_altertable.html
  database.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const [index, sql] of migrations.entries()) {
      database.transaction(() => {
        const { user_version } = versionRowSchema.parse(database.get('PRAGMA user_version'));
        if (index < user_version) return;
        database.exec(sql);
        checkReferences(database, index + 1);
        database.exec(`PRAGMA user_version = ${index + 1}`);
      });
    }
  } finally {
    database.exec('PRAGMA foreign_keys = ON');
  }
}

/** Does by hand what SQLite does while foreign keys are on. */
function checkReferences(database: Database, version: number): void {
  const tables = new Set(database.all('PRAGMA foreign_key_check').map(({ table }) => table));
  if (tables.size === 0) return;
  const names = [...tables].join(', ');
  throw new Error(`Migration ${version} leaves rows in ${names} that refer to nothing.`);
}
