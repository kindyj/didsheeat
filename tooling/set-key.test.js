// Proves, by reading scripts/set-key.ps1, that the key it asks for stays out of sight.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const path = join(import.meta.dirname, '..', 'scripts', 'set-key.ps1');
const lines = readFileSync(path, 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'));
const code = lines.join('\n');

test('takes the name of the provider and no key', () => {
  const parameters = /^param\(\n([\s\S]*?)\n\)$/m.exec(code)?.[1];
  assert.deepEqual(parameters?.match(/\$\w+/g), ['$true', '$Provider']);
  assert.match(parameters, /\[ValidateSet\('Resend', 'Google'\)\]/);
  assert.doesNotMatch(code, /\$args\b|\$input\b|\$env:(?!AZ_INSTALLER\b)/i);
});

test('knows one setting for each provider, by the name the server reads', () => {
  const settings = readFileSync(
    join(import.meta.dirname, '..', 'server', 'src', 'settings.ts'),
    'utf8',
  );
  const named = [...code.matchAll(/^(\w+) = @\{ setting = '(\w+)'; /gm)].map(([, ...pair]) => pair);
  assert.deepEqual(named, [
    ['Resend', 'RESEND_API_KEY'],
    ['Google', 'GOOGLE_CLIENT_SECRET'],
  ]);
  for (const [, setting] of named) assert.ok(settings.includes(`${setting}: z`), setting);
});

test('a key it accepts can end neither the text nor the line az reads', () => {
  const shapes = [...code.matchAll(/shape = '([^']+)'/g)].map(([, shape]) => shape);
  assert.equal(shapes.length, 2);
  for (const shape of shapes) assert.match(shape, /^\\A(?:re_)?\[A-Za-z0-9_-?\](?:\+|\{20,\})\\z$/);
});

test('asks for the key with hidden input', () => {
  const prompts = lines.filter((line) => /Read-Host/i.test(line));
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /^\$typed = Read-Host .*-AsSecureString$/);
});

test('uses the key only to check it and to pipe it to az', () => {
  // Every line that holds the key, so that a new one has to be looked at here.
  assert.deepEqual(
    lines.filter((line) => /\$\{?(key|typed)\b/i.test(line)),
    [
      '$typed = Read-Host -Prompt "$what (hidden)" -AsSecureString',
      "$key = [System.Net.NetworkCredential]::new('', $typed).Password.Trim()",
      'if (-not $key) { throw "The $what was empty. Nothing was changed." }',
      'if ($key -cnotmatch $key_shape) {',
      '"{`"$setting`":`"$key`"}" |',
      '$key = $null',
      '$typed.Dispose()',
    ],
  );
});

test('gives az the key through its input, and drops what az says', () => {
  const save = lines[lines.findIndex((line) => line.includes('$key`"}" |')) + 1];
  assert.match(save, /^& \$az .* appsettings set .*--settings '@-' --output none \*> \$null$/);
});

test('lists the settings by name only', () => {
  const lists = lines.filter((line) => line.includes('appsettings list'));
  assert.equal(lists.length, 1);
  assert.match(lists[0], /--query '\[\]\.name'/);
});

test('writes no file and no transcript', () => {
  assert.doesNotMatch(code, /WriteAll|Out-File|Set-Content|Add-Content|Tee-Object|Transcript/i);
  assert.deepEqual(code.match(/\S*>\s*\S+/g), ['*> $null']);
});
