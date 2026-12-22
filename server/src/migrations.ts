import { z } from 'zod';

import type { Database } from './ports/index.ts';

const ACCOUNTS_AND_HOUSEHOLDS = `
  CREATE TABLE households (
    id TEXT PRIMARY KEY,
    display_units TEXT NOT NULL CHECK (display_units IN ('metric', 'us')),
    created_at_ms INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE caregivers (
    id TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    joined_at_ms INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX caregivers_by_household ON caregivers (household_id);

  CREATE TABLE sign_ups (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX sign_ups_by_email ON sign_ups (email);

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    caregiver_id TEXT NOT NULL REFERENCES caregivers (id) ON DELETE CASCADE,
    expires_at_ms INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX sessions_by_caregiver ON sessions (caregiver_id);

  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY,
    caregiver_id TEXT NOT NULL REFERENCES caregivers (id) ON DELETE CASCADE,
    expires_at_ms INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX password_resets_by_caregiver ON password_resets (caregiver_id);

  CREATE TABLE invitations (
    token_hash TEXT PRIMARY KEY,
    household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    invited_by_caregiver_id TEXT NOT NULL REFERENCES caregivers (id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX invitations_by_household ON invitations (household_id);
  CREATE INDEX invitations_by_caregiver ON invitations (invited_by_caregiver_id);
  CREATE INDEX invitations_by_email ON invitations (email);
`;

/** Add to the end. A migration that has reached the live site is never edited or moved. */
const MIGRATIONS = [ACCOUNTS_AND_HOUSEHOLDS];

const versionRowSchema = z.object({ user_version: z.int() });

/** Brings the database to the newest schema. Its `user_version` counts the migrations it has had. */
export function migrate(database: Database): void {
  const { user_version } = versionRowSchema.parse(database.get('PRAGMA user_version'));
  for (const [index, sql] of MIGRATIONS.entries()) {
    if (index < user_version) continue;
    database.transaction(() => {
      database.exec(sql);
      database.exec(`PRAGMA user_version = ${index + 1}`);
    });
  }
}
