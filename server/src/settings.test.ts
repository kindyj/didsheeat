import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSettings } from './settings.ts';

test('every setting has a default', () => {
  assert.deepEqual(parseSettings({}), {
    host: '127.0.0.1',
    port: 3000,
    data_dir: 'data',
    database_path: 'data/didsheeat.db',
    public_url: 'http://127.0.0.1:3000',
    visitor_header: undefined,
    resend_api_key: undefined,
    mail_from: 'Did She Eat <no-reply@mail.didsheeat.com>',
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
