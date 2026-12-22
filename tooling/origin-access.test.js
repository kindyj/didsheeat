// Proves the web app's access rules would let in the listed ranges and nobody else.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const rule_file = join(import.meta.dirname, '..', 'azure', 'origin-access.json');
const { properties } = JSON.parse(readFileSync(rule_file, 'utf8'));
const rules = properties.ipSecurityRestrictions;

/** The address as a URL parser reads it, which throws when it is not one. */
function canonicalAddress(address) {
  const is_v6 = address.includes(':');
  const { hostname } = new URL(is_v6 ? `http://[${address}]` : `http://${address}`);
  return is_v6 ? hostname.slice(1, -1) : hostname;
}

test('everything not listed is denied', () => {
  assert.equal(properties.ipSecurityRestrictionsDefaultAction, 'Deny');
});

test('every rule allows one valid address range', () => {
  assert.ok(rules.length > 0);
  for (const { name, action, ipAddress } of rules) {
    assert.equal(action, 'Allow', name);
    const [address, prefix, ...rest] = ipAddress.split('/');
    assert.equal(canonicalAddress(address), address, `${name}: ${ipAddress}`);
    assert.match(address, /^[\d.]+$|:/, `${name}: ${ipAddress}`);
    assert.match(prefix ?? '', /^[1-9]\d*$/, `${name}: ${ipAddress}`);
    assert.ok(Number(prefix) <= (address.includes(':') ? 128 : 32), `${name}: ${ipAddress}`);
    assert.deepEqual(rest, [], `${name}: ${ipAddress}`);
  }
});

test('no range, name or priority is repeated', () => {
  for (const key of ['ipAddress', 'name', 'priority']) {
    assert.equal(new Set(rules.map((rule) => rule[key])).size, rules.length, key);
  }
});
