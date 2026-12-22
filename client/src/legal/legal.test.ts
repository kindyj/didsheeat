import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CONTACT_EMAIL, EFFECTIVE_DATE } from './document.ts';
import { LegalLinks, PrivacyScreen, TermsScreen } from './index.ts';
import { PRIVACY_POLICY } from './privacy-text.ts';

const PAGES = [
  { route: 'privacy', screen: PrivacyScreen, component: 'PrivacyScreen', title: 'Privacy policy' },
  { route: 'terms', screen: TermsScreen, component: 'TermsScreen', title: 'Terms of use' },
];

for (const { route, screen, component, title } of PAGES) {
  test(`/${route} shows its title, the effective date and the contact address`, () => {
    const route_file = readFileSync(new URL(`../app/${route}.tsx`, import.meta.url), 'utf8');
    assert.equal(route_file.trim(), `export { ${component} as default } from '@/legal';`);

    const page = renderToStaticMarkup(createElement(screen));
    assert.ok(page.includes(title));
    assert.equal(EFFECTIVE_DATE, '2026-12-22');
    assert.ok(page.includes(`Effective ${EFFECTIVE_DATE}`));
    assert.equal(CONTACT_EMAIL, 'joshkindy@gmail.com');
    assert.ok(page.includes(`mailto:${CONTACT_EMAIL}`));
  });
}

test('the links at the foot of a screen lead to both pages', () => {
  const links = renderToStaticMarkup(createElement(LegalLinks));
  assert.ok(links.includes('href="/privacy"'));
  assert.ok(links.includes('href="/terms"'));
});

test('the privacy policy names everything that is stored', () => {
  const stored = PRIVACY_POLICY.sections.find(({ heading }) => heading === 'What is stored');
  const list = stored?.bullets?.join(' ').toLowerCase() ?? '';
  const fields = [
    'email address',
    'password only as a one-way hash',
    'name',
    'date of birth',
    'feeding',
    'pumping',
    'diaper',
    'weigh-in',
    'note',
    'time offset',
    'which caregiver',
    'timers',
    'email addresses it invites',
    'units',
    'sign-in tokens, and only as hashes',
  ];
  for (const field of fields) assert.ok(list.includes(field), `not named: ${field}`);
});
