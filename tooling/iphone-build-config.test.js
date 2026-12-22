// Proves what the iPhone build reads: a store profile, no Apple credential in a public file, no Android.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const client_root = join(import.meta.dirname, '..', 'client');
const readJson = (name) => JSON.parse(readFileSync(join(client_root, name), 'utf8'));

const eas_config = readJson('eas.json');
const app_config = readJson('app.json').expo;

// What EAS reads from these files to sign in to Apple or to sign a build.
const CREDENTIAL_KEY =
  /apple|team|ascapp|ascapi|password|keypath|keyid|issuer|credential|token|secret/i;
const CREDENTIAL_VALUE = /@[\w-]+\.\w|\.(p8|p12|pem|key|mobileprovision)\b/i;

/** Every property in a parsed JSON value, at any depth. */
function properties(value) {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, child]) => [[name, child], ...properties(child)]);
}

test('a production profile builds for the App Store', () => {
  const { production } = eas_config.build;

  assert.equal(production.distribution, 'store');
  assert.equal(production.autoIncrement, true);
  assert.ok(production.ios);
  assert.equal(eas_config.cli.appVersionSource, 'remote');
  assert.match(eas_config.cli.version, /^>= \d+\.\d+\.\d+$/);
  assert.ok(eas_config.submit.production.ios);
});

test('a preview profile is for internal distribution', () => {
  assert.equal(eas_config.build.preview.distribution, 'internal');
});

test('neither file holds an Apple account or a credential', () => {
  for (const [name, value] of properties({ eas_config, app_config })) {
    assert.doesNotMatch(name, CREDENTIAL_KEY);
    if (typeof value === 'string') assert.doesNotMatch(value, CREDENTIAL_VALUE, name);
  }
});

test('the app is com.didsheeat.app and declares no non-exempt encryption', () => {
  assert.equal(app_config.ios.bundleIdentifier, 'com.didsheeat.app');
  assert.equal(app_config.ios.config.usesNonExemptEncryption, false);
});

test('the icon is a 1024 pixel square PNG', () => {
  const png = readFileSync(join(client_root, app_config.icon));

  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1024, 1024]);
});

test('nothing builds for Android', () => {
  const names = properties({ eas_config, app_config }).map(([name]) => name);

  assert.ok(!names.includes('android'));
  assert.ok(!app_config.platforms.includes('android'));
});
