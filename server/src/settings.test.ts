import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSettings } from './settings.ts';

test('every setting has a default', () => {
  assert.deepEqual(parseSettings({}), {
    host: '127.0.0.1',
    port: 3000,
    data_dir: 'data',
    database_path: 'data/didsheeat.db',
    web_dir: 'client/dist',
    public_url: 'http://127.0.0.1:3000',
    visitor_header: undefined,
    resend_api_key: undefined,
    mail_from: 'Did She Eat <no-reply@mail.didsheeat.com>',
    google: undefined,
    origin_check: undefined,
    backup_container: undefined,
  });
});

test('reads a port', () => {
  assert.equal(parseSettings({ PORT: '8080' }).port, 8080);
});

for (const port of ['', ' ', 'three thousand', '80.5', '-1', '0x50', '65536']) {
  test(`refuses "${port}" as a port, naming the setting`, () => {
    assert.throws(() => parseSettings({ PORT: port }), /PORT must be a whole number, 0 to 65535/);
  });
}

test('the database is in the data folder unless it has a path of its own', () => {
  const DATA_DIR = '/home/data';
  assert.equal(parseSettings({ DATA_DIR }).database_path, '/home/data/didsheeat.db');
  assert.equal(parseSettings({ DATA_DIR, DATABASE_PATH: 'my.db' }).database_path, 'my.db');
});

for (const name of ['HOST', 'DATABASE_PATH']) {
  test(`refuses an empty ${name}, naming the setting`, () => {
    assert.throws(() => parseSettings({ [name]: '' }), new RegExp(`at ${name}\\b`));
  });
}

test('the public address loses a slash at its end, so that a path can follow it', () => {
  assert.equal(parseSettings({ PUBLIC_URL: 'https://a.test/' }).public_url, 'https://a.test');
});

for (const address of ['', 'didsheeat.com', 'ftp://a.test', 'https://a.test/?q=1']) {
  test(`refuses "${address}" as the public address, naming the setting`, () => {
    assert.throws(() => parseSettings({ PUBLIC_URL: address }), /PUBLIC_URL/);
  });
}

test('reads the name of the header holding the visitor address', () => {
  const { visitor_header } = parseSettings({ VISITOR_HEADER: 'X-Visitor' });
  assert.equal(visitor_header, 'X-Visitor');
  assert.throws(() => parseSettings({ VISITOR_HEADER: 'two words' }), /VISITOR_HEADER/);
});

for (const sender of ['hello@mail.example.com', 'Did She Eat <hello@mail.example.com>']) {
  test(`reads "${sender}" as the sender of mail`, () => {
    assert.equal(parseSettings({ MAIL_FROM: sender }).mail_from, sender);
  });
}

for (const sender of ['', 'Did She Eat', 'hello@localhost', 'Did She Eat hello@example.com']) {
  test(`refuses "${sender}" as the sender of mail, naming the setting`, () => {
    const environment = { RESEND_API_KEY: 're_not_a_key', MAIL_FROM: sender };
    assert.throws(() => parseSettings(environment), /MAIL_FROM must be an email address/);
  });
}

for (const api_key of ['', 'sk_not_a_key', 're_', 're_not_a_key\n', 're_not a key']) {
  test(`refuses ${JSON.stringify(api_key)} as a Resend key, without repeating it`, () => {
    assert.throws(
      () => parseSettings({ RESEND_API_KEY: api_key }),
      ({ message }: Error) =>
        message.includes('RESEND_API_KEY must be a Resend key') &&
        (api_key.trim().length < 4 || !message.includes(api_key.trim())),
    );
  });
}

const GOOGLE = {
  GOOGLE_CLIENT_ID: '1234567890-abc123.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'not-a-google-client-secret',
};

test('Google is used once both its settings are there', () => {
  assert.deepEqual(parseSettings(GOOGLE).google, {
    client_id: GOOGLE.GOOGLE_CLIENT_ID,
    client_secret: GOOGLE.GOOGLE_CLIENT_SECRET,
  });
});

test('the Google secret may be saved before the client id, which turns signing in on', () => {
  const { GOOGLE_CLIENT_SECRET } = GOOGLE;
  assert.equal(parseSettings({ GOOGLE_CLIENT_SECRET }).google, undefined);
});

test('refuses a Google client id with no secret, naming the setting', () => {
  const { GOOGLE_CLIENT_ID } = GOOGLE;
  assert.throws(() => parseSettings({ GOOGLE_CLIENT_ID }), /GOOGLE_CLIENT_SECRET must be set/);
});

for (const client_id of [
  '',
  'abc123.apps.googleusercontent.com',
  '1234567890-abc123.example.com',
  '1234567890-abc123.apps.googleusercontent.com.example.com',
  ' 1234567890-abc123.apps.googleusercontent.com',
]) {
  test(`refuses "${client_id}" as a Google client id, naming the setting`, () => {
    const environment = { ...GOOGLE, GOOGLE_CLIENT_ID: client_id };
    assert.throws(() => parseSettings(environment), /GOOGLE_CLIENT_ID must be/);
  });
}

for (const secret of ['', 'too-short', 'two words that are long enough', GOOGLE.GOOGLE_CLIENT_ID]) {
  test(`refuses ${JSON.stringify(secret)} as the Google secret, without repeating it`, () => {
    assert.throws(
      () => parseSettings({ ...GOOGLE, GOOGLE_CLIENT_SECRET: secret }),
      ({ message }: Error) =>
        message.includes('GOOGLE_CLIENT_SECRET must be') && (!secret || !message.includes(secret)),
    );
  });
}

const ORIGIN_SECRET = 'not-a-real-secret-'.repeat(2);
const TWO_SECRETS = `${ORIGIN_SECRET},${'nor-is-the-next-one-'.repeat(2)}`;

test('the origin check is on once its secret is set, and takes two while it is changed', () => {
  assert.deepEqual(parseSettings({ ORIGIN_SECRET }).origin_check, {
    secrets: [ORIGIN_SECRET],
    is_report_only: false,
  });
  assert.deepEqual(parseSettings({ ORIGIN_SECRET: TWO_SECRETS }).origin_check, {
    secrets: TWO_SECRETS.split(','),
    is_report_only: false,
  });
});

test('the origin check only reports when it is told to', () => {
  assert.deepEqual(parseSettings({ ORIGIN_SECRET, ORIGIN_CHECK: 'report' }).origin_check, {
    secrets: [ORIGIN_SECRET],
    is_report_only: true,
  });
});

for (const secret of [
  '',
  'x'.repeat(31),
  ` ${ORIGIN_SECRET}`,
  `${ORIGIN_SECRET}\n`,
  `${ORIGIN_SECRET}$1`,
  `${ORIGIN_SECRET},`,
  `,${ORIGIN_SECRET}`,
  `${ORIGIN_SECRET},too-short`,
  TWO_SECRETS.replace(',', ', '),
  `${TWO_SECRETS},${ORIGIN_SECRET}`,
]) {
  test(`refuses ${JSON.stringify(secret)} as the origin secret, without repeating it`, () => {
    assert.throws(
      () => parseSettings({ ORIGIN_SECRET: secret }),
      ({ message }: Error) =>
        message.includes('ORIGIN_SECRET must be') &&
        secret.split(',').every((value) => !value.trim() || !message.includes(value.trim())),
    );
  });
}

for (const check of ['', 'Report', 'reports', 'on', 'off', 'true']) {
  test(`refuses "${check}" as the way to check the origin, naming the setting`, () => {
    assert.throws(
      () => parseSettings({ ORIGIN_SECRET, ORIGIN_CHECK: check }),
      ({ message }: Error) =>
        message.includes('ORIGIN_CHECK must be report') && !message.includes(ORIGIN_SECRET),
    );
  });
}

test('refuses to report on an origin secret that is not there, naming the setting', () => {
  assert.throws(() => parseSettings({ ORIGIN_CHECK: 'report' }), /ORIGIN_CHECK must not be set/);
});

const CONTAINER_URL = 'https://examplebackups.blob.core.windows.net/database';

test('backups are kept once their container is named, as the identity Azure gives the app', () => {
  const identity = {
    IDENTITY_ENDPOINT: 'http://127.0.0.1:1/token',
    IDENTITY_HEADER: 'not-a-secret',
  };
  assert.equal(parseSettings(identity).backup_container, undefined);
  assert.deepEqual(
    parseSettings({ ...identity, BACKUP_CONTAINER_URL: CONTAINER_URL }).backup_container,
    {
      container_url: CONTAINER_URL,
      identity_endpoint: identity.IDENTITY_ENDPOINT,
      identity_header: identity.IDENTITY_HEADER,
    },
  );
});

for (const container_url of [
  '',
  'http://examplebackups.blob.core.windows.net/database',
  'https://examplebackups.blob.core.windows.net',
  `${CONTAINER_URL}/`,
  `${CONTAINER_URL}?sig=not-a-signature`,
  'https://examplebackups.blob.core.windows.net.example.com/database',
  'https://example.com/examplebackups.blob.core.windows.net/database',
]) {
  test(`refuses "${container_url}" as the backup container, naming the setting`, () => {
    assert.throws(
      () => parseSettings({ BACKUP_CONTAINER_URL: container_url }),
      /BACKUP_CONTAINER_URL must be/,
    );
  });
}
