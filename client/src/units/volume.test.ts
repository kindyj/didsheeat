import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readVolume, totalVolumeText, volumeNumber, volumeText } from './volume.ts';

test('ounces are stored as whole millilitres', () => {
  assert.equal(readVolume('4', 'us'), 118);
  assert.equal(readVolume(' 3.5 ', 'us'), 104);
  assert.equal(readVolume('3,5', 'us'), 104);
  assert.equal(readVolume('.5', 'us'), 15);
});

test('millilitres are stored as typed, to the whole one', () => {
  assert.equal(readVolume('90', 'metric'), 90);
  assert.equal(readVolume('90.4', 'metric'), 90);
});

test('what is not an amount, or more than a bottle holds, is refused', () => {
  for (const typed of ['', '0', '0.01', '-3', 'four', '1.2.3', '1e2', '2001', '.']) {
    assert.equal(readVolume(typed, 'metric'), undefined, typed);
  }
  assert.equal(readVolume('2000', 'metric'), 2000);
  assert.equal(readVolume('68', 'us'), undefined);
});

test('an amount typed in ounces is shown as it was typed', () => {
  for (const typed of ['4', '3.5', '3.25', '4.25', '4.75', '0.5', '2.1']) {
    assert.equal(volumeNumber(readVolume(typed, 'us') ?? 0, 'us'), typed);
  }
});

test('every quarter and every tenth of an ounce is shown as it was typed', () => {
  for (const parts_per_ounce of [4, 10]) {
    for (let part = 1; part / parts_per_ounce <= 67; part += 1) {
      const typed = String(part / parts_per_ounce);
      assert.equal(volumeNumber(readVolume(typed, 'us') ?? 0, 'us'), typed);
    }
  }
});

test('every stored amount survives being shown in ounces and saved again', () => {
  for (let volume_ml = 1; volume_ml <= 2000; volume_ml += 1) {
    assert.equal(readVolume(volumeNumber(volume_ml, 'us'), 'us'), volume_ml);
  }
});

test('amounts are written with their unit, and a total to a tenth of an ounce', () => {
  assert.equal(volumeText(118, 'us'), '4 oz');
  assert.equal(volumeText(118, 'metric'), '118 ml');
  assert.equal(totalVolumeText(430, 'us'), '14.5 oz');
  assert.equal(totalVolumeText(430, 'metric'), '430 ml');
});
