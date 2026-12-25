// Proves what azure/backup-storage.json would create. It cannot tell what Azure holds.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const read = (path) => readFileSync(join(repository_root, path), 'utf8');
const { variables, resources } = JSON.parse(read('azure/backup-storage.json'));

const BLOBS = 'Microsoft.Storage/storageAccounts/blobServices/containers/blobs';

/** The properties of the one resource of a type. */
function propertiesOf(type) {
  const matches = resources.filter((resource) => resource.type === type);
  assert.equal(matches.length, 1, type);
  return matches[0].properties;
}

test('the file makes the storage and its role, and nothing else', () => {
  assert.deepEqual(resources.map(({ type }) => type).toSorted(), [
    'Microsoft.Authorization/roleAssignments',
    'Microsoft.Authorization/roleDefinitions',
    'Microsoft.Storage/storageAccounts',
    'Microsoft.Storage/storageAccounts/blobServices',
    'Microsoft.Storage/storageAccounts/blobServices/containers',
    'Microsoft.Storage/storageAccounts/managementPolicies',
  ]);
});

test('nothing in it is public, and no key opens it', () => {
  const account = propertiesOf('Microsoft.Storage/storageAccounts');
  assert.equal(account.allowBlobPublicAccess, false);
  assert.equal(account.allowSharedKeyAccess, false);
  assert.equal(account.supportsHttpsTrafficOnly, true);
  assert.equal(account.minimumTlsVersion, 'TLS1_2');
  const container = propertiesOf('Microsoft.Storage/storageAccounts/blobServices/containers');
  assert.equal(container.publicAccess, 'None');
});

test('a backup is deleted after 30 days, and no other copy of it is kept', () => {
  const { policy } = propertiesOf('Microsoft.Storage/storageAccounts/managementPolicies');
  assert.equal(policy.rules.length, 1);
  const [{ enabled, definition }] = policy.rules;
  assert.equal(enabled, true);
  assert.deepEqual(definition, {
    filters: { blobTypes: ['blockBlob'], prefixMatch: ["[concat(variables('container'), '/')]"] },
    actions: { baseBlob: { delete: { daysAfterCreationGreaterThan: 30 } } },
  });
  const service = propertiesOf('Microsoft.Storage/storageAccounts/blobServices');
  assert.equal(service.isVersioningEnabled, false);
  assert.equal(service.deleteRetentionPolicy.enabled, false);
});

test('the web app may read a backup and add one, in this container only', () => {
  const { permissions } = propertiesOf('Microsoft.Authorization/roleDefinitions');
  assert.deepEqual(permissions, [
    {
      actions: [],
      notActions: [],
      dataActions: [`${BLOBS}/read`, `${BLOBS}/add/action`],
      notDataActions: [],
    },
  ]);
  const { scope } = resources.find(({ type }) => type.endsWith('/roleAssignments'));
  assert.equal(scope, "[variables('containerId')]");
});

test('docs/hosting.md gives the setting the address of this container', () => {
  const address = `https://${variables.account}.blob.core.windows.net/${variables.container}`;
  assert.ok(read('docs/hosting.md').includes(`\`${address}\``), address);
});
