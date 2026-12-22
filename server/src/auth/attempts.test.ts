import assert from 'node:assert/strict';
import { test } from 'node:test';

import { movableClock } from '../ports/fixed-clock.ts';
import { ATTEMPT_LIMITS, attemptCounter, type AttemptKind } from './attempts.ts';

const { window_secs } = ATTEMPT_LIMITS.sign_in;

function requestFrom(address: string, headers: Record<string, string> = {}) {
  return { get: (name: string) => headers[name], socket: { remoteAddress: address } };
}

/** Makes every attempt of a kind that one window allows. */
function spend(count: (kind: AttemptKind) => void, kind: AttemptKind = 'sign_in') {
  for (let made = 0; made < ATTEMPT_LIMITS[kind].max_attempts; made += 1) count(kind);
}

test('refuses the attempt after the last allowed one until the window ends', () => {
  const clock = movableClock('2026-01-02T03:04:05.000Z');
  const countAttempt = attemptCounter({ clock });
  const count = () => countAttempt('sign_in', requestFrom('192.0.2.1'));

  spend(count);
  clock.advance(10_000);
  assert.throws(count, { status: 429, retry_after_secs: window_secs - 10 });
  clock.advance((window_secs - 10) * 1000 - 1);
  assert.throws(count, { status: 429, retry_after_secs: 1 });
  clock.advance(1);
  count();
});

test('counts each address and each kind of attempt apart', () => {
  const countAttempt = attemptCounter({ clock: movableClock('2026-01-02T03:04:05.000Z') });
  spend((kind) => countAttempt(kind, requestFrom('192.0.2.1')));
  countAttempt('sign_in', requestFrom('192.0.2.2'));
  countAttempt('sign_up', requestFrom('192.0.2.1'));
});

const SAME_VISITOR = [
  ['192.0.2.1', '::ffff:192.0.2.1'],
  ['2001:db8:1:2::1', '2001:db8:1:2:ffff:ffff:ffff:ffff'],
  ['2001:db8::1', '2001:0DB8:0:0:9::'],
] as const;
for (const [first, second] of SAME_VISITOR) {
  test(`counts ${first} and ${second} together`, () => {
    const countAttempt = attemptCounter({ clock: movableClock('2026-01-02T03:04:05.000Z') });
    spend((kind) => countAttempt(kind, requestFrom(first)));
    assert.throws(() => countAttempt('sign_in', requestFrom(second)), { status: 429 });
  });
}

test('counts neighbouring IPv6 networks apart', () => {
  const countAttempt = attemptCounter({ clock: movableClock('2026-01-02T03:04:05.000Z') });
  spend((kind) => countAttempt(kind, requestFrom('2001:db8:1:2::1')));
  countAttempt('sign_in', requestFrom('2001:db8:1:3::1'));
});

test('takes the address from the named header, or the connection when it holds none', () => {
  const countAttempt = attemptCounter({
    clock: movableClock('2026-01-02T03:04:05.000Z'),
    visitor_header: 'x-visitor',
  });
  const PROXY = '198.51.100.1';
  spend((kind) => countAttempt(kind, requestFrom(PROXY, { 'x-visitor': '192.0.2.1' })));
  assert.throws(
    () => countAttempt('sign_in', requestFrom('198.51.100.9', { 'x-visitor': '192.0.2.1' })),
    { status: 429 },
  );
  countAttempt('sign_in', requestFrom(PROXY, { 'x-visitor': '192.0.2.2' }));

  spend((kind) => countAttempt(kind, requestFrom(PROXY)), 'sign_up');
  assert.throws(
    () => countAttempt('sign_up', requestFrom(PROXY, { 'x-visitor': 'not an address' })),
    { status: 429 },
  );
});

test('without a named header, headers are not read', () => {
  const countAttempt = attemptCounter({ clock: movableClock('2026-01-02T03:04:05.000Z') });
  spend((kind) => countAttempt(kind, requestFrom('192.0.2.1')));
  assert.throws(
    () => countAttempt('sign_in', requestFrom('192.0.2.1', { 'x-forwarded-for': '192.0.2.7' })),
    { status: 429 },
  );
});
