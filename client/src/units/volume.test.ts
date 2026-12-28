import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  aboutVolumeText,
  readVolume,
  readVolumeOrZero,
  sumText,
  totalVolumeText,
  volumeNumber,
  volumeText,
} from './volume.ts';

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

test('where none is an amount too, a typed zero is read and an empty field is not', () => {
  assert.equal(readVolumeOrZero('0', 'us'), 0);
  assert.equal(readVolumeOrZero('0.0', 'metric'), 0);
  assert.equal(readVolumeOrZero('4', 'us'), 118);
  for (const typed of ['', '0.001', 'none', '-1']) {
    assert.equal(readVolumeOrZero(typed, 'us'), undefined, typed);
  }
});

test('a sum is written to a tenth of an ounce, but one amount alone as it was typed', () => {
  assert.equal(sumText([96, 126], 'us'), '7.5 oz');
  assert.equal(sumText([96], 'us'), '3.25 oz');
  assert.equal(sumText([0, 96], 'us'), '3.25 oz');
  assert.equal(sumText([0, 0], 'us'), '0 oz');
  assert.equal(sumText([96, 126], 'metric'), '222 ml');
});

test('a total of bottles in ounces is to the half ounce, unless it is one or very small', () => {
  assert.equal(aboutVolumeText(89, 8, 'us'), 'about 24 oz');
  assert.equal(aboutVolumeText(104, 7, 'us'), 'about 24.5 oz');
  assert.equal(aboutVolumeText(104, 1, 'us'), '3.5 oz');
  assert.equal(aboutVolumeText(7, 2, 'us'), '0.47 oz');
  assert.equal(aboutVolumeText(90, 8, 'metric'), '720 ml');
});
