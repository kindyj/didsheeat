import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { HealthScreen } from './health-screen.tsx';

test('the home screen links to the privacy policy and the terms', () => {
  const screen = renderToStaticMarkup(createElement(HealthScreen));
  assert.ok(screen.includes('href="/privacy"'));
  assert.ok(screen.includes('href="/terms"'));
});
