import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agoText, durationText, readDuration, stopwatchText } from './entry-words.ts';

const MINUTE_MS = 60_000;

test('how long ago is said in hours and minutes', () => {
  const now_ms = Date.parse('2026-01-02T03:00Z');
  const ago = (minutes: number) => agoText(now_ms - minutes * MINUTE_MS, now_ms);
  assert.equal(ago(0.9), 'just now');
  assert.equal(ago(1), '1 min ago');
  assert.equal(ago(59.9), '59 min ago');
  assert.equal(ago(60), '1 h ago');
  assert.equal(ago(130), '2 h 10 min ago');
  assert.equal(ago(24 * 60), '1 day ago');
  assert.equal(ago(50 * 60), '2 days 2 h ago');
});

test('a feeding dated ahead by another device’s clock is just now', () => {
  assert.equal(agoText(10 * MINUTE_MS, 0), 'just now');
});

test('a running timer counts seconds, and never below nothing', () => {
  assert.equal(stopwatchText(0, 65_900), '1:05');
  assert.equal(stopwatchText(0, 3_605_000), '1:00:05');
  assert.equal(stopwatchText(5000, 0), '0:00');
});

test('a duration is said to the minute', () => {
  assert.equal(durationText(20), 'under a minute');
  assert.equal(durationText(754), '13 min');
  assert.equal(durationText(3600), '1 h');
  assert.equal(durationText(4500), '1 h 15 min');
});

test('a duration is typed in minutes, up to a day', () => {
  assert.equal(readDuration('12'), 720);
  assert.equal(readDuration('1.5'), 90);
  assert.equal(readDuration('1440'), 86_400);
  for (const typed of ['', '0', '1441', '-1', 'ten']) assert.equal(readDuration(typed), undefined);
});
