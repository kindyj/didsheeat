// Proves the rule file denies by default and allows exactly the ranges listed here. It
// cannot tell whether Azure holds these rules, or whether Cloudflare has changed its list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// Copied from https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6 on
// 2026-12-22. Change it from there, never from the rule file.
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

const rule_file = join(import.meta.dirname, '..', 'azure', 'origin-access.json');
const contents = JSON.parse(readFileSync(rule_file, 'utf8'));
const { properties } = contents;
const rules = properties.ipSecurityRestrictions;

/** The address as one number, and how many bits it has. */
function readAddress(address) {
  if (!address.includes(':')) {
    const bytes = address.split('.');
    assert.ok(bytes.length === 4 && bytes.every((byte) => /^\d{1,3}$/.test(byte) && byte < 256));
    return { bits: 32, number: bytes.reduce((sum, byte) => sum * 256n + BigInt(byte), 0n) };
  }
  const [start, end] = address.split('::').map((half) => (half ? half.split(':') : []));
  const gap = end ? Array(8 - start.length - end.length).fill('0') : [];
  const groups = [...start, ...gap, ...(end ?? [])];
  assert.ok(groups.length === 8 && groups.every((group) => /^[0-9a-f]{1,4}$/.test(group)));
  return {
    bits: 128,
    number: groups.reduce((sum, group) => sum * 65536n + BigInt(`0x${group}`), 0n),
  };
}

// Applying the file sends all of it to Azure, so anything else in it would change the web app.
test('the file sets the access rules and nothing else', () => {
  assert.deepEqual(Object.keys(contents), ['properties']);
  assert.deepEqual(Object.keys(properties).toSorted(), [
    'ipSecurityRestrictions',
    'ipSecurityRestrictionsDefaultAction',
  ]);
  for (const rule of rules) {
    assert.deepEqual(
      Object.keys(rule).toSorted(),
      ['action', 'description', 'ipAddress', 'name', 'priority'],
      rule.name,
    );
  }
});

test('everything not listed is denied', () => {
  assert.equal(properties.ipSecurityRestrictionsDefaultAction, 'Deny');
});

test("the ranges are Cloudflare's, with none missing, added or changed", () => {
  const ranges = rules.map(({ ipAddress }) => ipAddress);
  assert.deepEqual(ranges.toSorted(), CLOUDFLARE_RANGES.toSorted());
});

test('every rule allows a range written from its first address', () => {
  for (const { name, action, ipAddress } of rules) {
    assert.equal(action, 'Allow', name);
    const [address, prefix] = ipAddress.split('/');
    const { bits, number } = readAddress(address);
    const range_size = 2n ** BigInt(bits - Number(prefix));
    assert.equal(number % range_size, 0n, `${name}: ${ipAddress}`);
  }
});

test('no name or priority is repeated', () => {
  for (const key of ['name', 'priority']) {
    assert.equal(new Set(rules.map((rule) => rule[key])).size, rules.length, key);
  }
});
