import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BUILDING_NOTICE, CONTACT_EMAIL, EFFECTIVE_DATE } from './document.ts';
import { LegalLinks, PrivacyScreen, TermsScreen } from './index.ts';
import { PRIVACY_POLICY } from './privacy-text.ts';
import { TERMS_OF_USE } from './terms-text.ts';

const PAGES = [
  { route: 'privacy', screen: PrivacyScreen, component: 'PrivacyScreen', words: PRIVACY_POLICY },
  { route: 'terms', screen: TermsScreen, component: 'TermsScreen', words: TERMS_OF_USE },
];

/** An email address, or one of the web addresses with a path that the pages write out. */
const ADDRESS = /[\w.]+@[\w.]+\.com|(?:didsheeat|github)\.com\/[\w/]+/g;

for (const { route, screen, component, words } of PAGES) {
  test(`/${route} makes every address it writes out a link`, () => {
    const page = renderToStaticMarkup(createElement(screen));
    const link_labels = [...page.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map(([, label]) => label);
    const written: string[] = JSON.stringify(words).match(ADDRESS) ?? [];

    assert.ok(written.includes(CONTACT_EMAIL));
    assert.deepEqual(
      link_labels.filter((label) => label?.match(ADDRESS)),
      written,
    );
  });

  test(`/${route} shows the notice, the effective date and every section`, () => {
    const route_file = readFileSync(new URL(`../app/${route}.tsx`, import.meta.url), 'utf8');
    assert.equal(route_file.trim(), `export { ${component} as default } from '@/legal';`);

    const page = renderToStaticMarkup(createElement(screen));
    assert.ok(page.includes(words.title));
    assert.ok(page.includes(BUILDING_NOTICE));
    assert.ok(page.includes(`In effect from ${EFFECTIVE_DATE}`));
    for (const { heading } of words.sections) {
      assert.ok(page.includes(`>${heading}<`), `section not shown: ${heading}`);
    }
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
    'password, scrambled',
    'name',
    'date of birth',
    'feeding',
    'pumping',
    'diaper',
    'weigh-in',
    'note',
    'time zone',
    'which caregiver',
    'timers',
    'when it was created',
    'when each caregiver joined',
    'email addresses of people you invite',
    'units',
    'scrambled code that keeps you signed in',
    'confirmation, password-reset and invitation links',
  ];
  for (const field of fields) assert.ok(list.includes(field), `not named: ${field}`);
});
