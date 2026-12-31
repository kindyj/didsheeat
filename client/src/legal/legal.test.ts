import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { AVAILABILITY_NOTICE, CONTACT_EMAIL, EFFECTIVE_DATE, WAYS_TO_SIGN_IN } from './document.ts';
import { LegalLinks, PrivacyScreen, TermsScreen } from './index.ts';
import { PRIVACY_POLICY } from './privacy-text.ts';
import { TERMS_OF_USE } from './terms-text.ts';

// Written out, so that a section dropped from the wording is missed here.
const PRIVACY_HEADINGS = [
  'The short version',
  'Who runs Did She Eat',
  'What is stored',
  'Signing in with Google',
  'People you invite',
  'On your device',
  'Cookies, ads and tracking',
  'What the person running it can read',
  'Companies that help run the service',
  'If you are outside the United States',
  'Deleting your account',
  'Copies, corrections and deletion',
  'Legal demands',
  'Children',
  'Not medical advice',
  'Changes to this policy',
  'Contact',
];

const TERMS_HEADINGS = [
  'The service',
  'Who may use it',
  'Acceptable use',
  'Not medical advice',
  'Your entries and privacy',
  'Ending your use',
  'The source code',
  'No warranty',
  'Limit of liability',
  'Governing law',
  'Changes to these terms',
  'Contact',
];

const PAGES = [
  {
    route: 'privacy',
    screen: PrivacyScreen,
    component: 'PrivacyScreen',
    words: PRIVACY_POLICY,
    headings: PRIVACY_HEADINGS,
  },
  {
    route: 'terms',
    screen: TermsScreen,
    component: 'TermsScreen',
    words: TERMS_OF_USE,
    headings: TERMS_HEADINGS,
  },
];

/** An email address, or one of the web addresses with a path that the pages write out. */
const ADDRESS = /[\w.]+@[\w.]+\.com|(?:didsheeat|github)\.com\/[\w/]+/g;

const DESTINATIONS = new Map([
  [CONTACT_EMAIL, `mailto:${CONTACT_EMAIL}`],
  ['didsheeat.com/privacy', '/privacy'],
  ['github.com/kindyj/didsheeat', 'https://github.com/kindyj/didsheeat'],
]);

for (const { route, screen, component, words, headings } of PAGES) {
  test(`/${route} links every address it writes out to that address`, () => {
    const page = renderToStaticMarkup(createElement(screen));
    const links = [...page.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)];
    const written: string[] = JSON.stringify(words).match(ADDRESS) ?? [];

    assert.ok(written.includes(CONTACT_EMAIL));
    assert.deepEqual(
      links.flatMap(([, href, label = '']) => (label.match(ADDRESS) ? [[label, href]] : [])),
      written.map((address) => [address, DESTINATIONS.get(address)]),
    );
  });

  test(`/${route} shows the notice, the effective date and every section`, () => {
    const route_file = readFileSync(new URL(`../app/${route}.tsx`, import.meta.url), 'utf8');
    assert.equal(route_file.trim(), `export { ${component} as default } from '@/legal';`);

    const page = renderToStaticMarkup(createElement(screen));
    assert.ok(page.includes(words.title));
    assert.ok(page.includes(AVAILABILITY_NOTICE));
    assert.match(AVAILABILITY_NOTICE, /^You can create an account on the website/);
    assert.ok(page.includes('run by Joshua Kindy, an individual in Michigan'));
    assert.ok(page.includes(WAYS_TO_SIGN_IN));
    assert.ok(page.includes('You must be at least 13 to have an account.'));
    assert.ok(page.includes(`In effect from ${EFFECTIVE_DATE}`));
    assert.deepEqual(
      words.sections.map(({ heading }) => heading),
      headings,
    );
    for (const heading of headings) {
      assert.ok(page.includes(`>${heading}<`), `section not shown: ${heading}`);
    }
    assert.equal(CONTACT_EMAIL, 'contact@didsheeat.com');
    assert.ok(page.includes(`mailto:${CONTACT_EMAIL}`));
  });
}

test('the links at the foot of a screen lead to both pages', () => {
  const links = renderToStaticMarkup(createElement(LegalLinks));
  assert.ok(links.includes('href="/privacy"'));
  assert.ok(links.includes('href="/terms"'));
});

/** The words of one section of the privacy policy, in lower case. */
function privacySection(wanted_heading: string): string {
  const section = PRIVACY_POLICY.sections.find(({ heading }) => heading === wanted_heading);
  return JSON.stringify(section).toLowerCase();
}

test('the privacy policy names everything that is stored', () => {
  const stored = PRIVACY_POLICY.sections.find(({ heading }) => heading === 'What is stored');
  const list = stored?.bullets?.join(' ').toLowerCase() ?? '';
  const fields = [
    'email address',
    'password, if you have one, scrambled',
    'the number google uses to identify your google account',
    'baby’s name',
    'date of birth, the date they were due and their sex, if you choose to give them',
    'when the baby was added',
    'feeding entries',
    'breast (side and duration)',
    'breast milk, formula or fortified breast milk',
    'from the freezer',
    'for fortified breast milk, the recipe it was made by',
    'pumping entries',
    'amount from each side, how much was frozen, and the duration',
    'diaper entries',
    'wet, dirty or both',
    'weigh-in entries: the baby’s weight, and whether the baby was clothed or unclothed',
    'note',
    'when it happened',
    'which baby',
    'when it was last changed',
    'which caregiver',
    'time zone',
    'timers',
    'feeding schedule, if one is set: the amount, how much it goes up and on which days, any maximum, whether it is paused, how many feedings a day, when it was set and last changed',
    'when it was created',
    'when each caregiver joined',
    'which of them is its owner',
    'units',
    'its recipe for fortified breast milk and when that was last changed',
    'email address of each person you invite, and that you invited them',
    'scrambled code that keeps you signed in',
    'confirmation, password-reset and invitation links',
  ];
  for (const field of fields) assert.ok(list.includes(field), `not named: ${field}`);
});

test('the privacy policy names everything kept on the device', () => {
  const words = privacySection('On your device');
  const kept = [
    'the code that keeps you signed in',
    'if you sign out without a connection',
    'dark or light',
    'ounces or millilitres',
    'kilograms or pounds for weigh-ins',
    'which baby you last switched to',
    'the website’s own files (its pages, code and pictures), kept by your browser',
    'they hold none of your records',
    'three random codes, kept in that browser tab only. they are removed when google sends you back to finish signing in, or when you close the tab.',
    'does not save your entries for use without a connection',
  ];
  for (const field of kept) assert.ok(words.includes(field), `not named: ${field}`);
});

test('the privacy policy says what Google is asked for and what it learns', () => {
  const words = privacySection('Signing in with Google');
  const said = [
    'only for your email address and the number that identifies your google account',
    'we store both',
    'google learns that you are signing in to did she eat, even if you do not finish',
    'whether it has verified that address and whether it belongs to a work or school account. we use that to sign you in and do not keep it',
    'the two are joined: your old password stops working and every device that was signed in is signed out',
    'doing that removes the google link until you next sign in with google, which ends that password again',
    'only for gmail addresses and for google work or school addresses',
    'if your account has a password and any other kind of address, you cannot open it with google: sign in with your password',
    'we do not send google anything you record',
  ];
  for (const phrase of said) assert.ok(words.includes(phrase), `not said: ${phrase}`);
  assert.ok(privacySection('Deleting your account').includes('google account number'));
  const companies = privacySection('Companies that help run the service');
  assert.ok(
    companies.includes('your email address and the number that identifies your google account'),
  );
});

test('both pages say when an account’s password may still be asked for', () => {
  assert.match(WAYS_TO_SIGN_IN, /you may be able to use your Google account instead/);
  assert.match(WAYS_TO_SIGN_IN, /already has an account here, we may ask for its password/);
});

test('the terms ask for a password and a Google account to be kept safe', () => {
  const words = JSON.stringify(TERMS_OF_USE);
  assert.ok(words.includes('Keep your password private. If you sign in with Google, keep'));
  assert.ok(words.includes('someone else is using your Did She Eat account'));
});

test('both pages say when a sole caregiver’s entries are deleted', () => {
  const [entries] = TERMS_OF_USE.sections.filter(
    ({ heading }) => heading === 'Your entries and privacy',
  );
  for (const words of [JSON.stringify(entries), privacySection('Deleting your account')]) {
    assert.match(words, /join another household/);
    assert.match(words, /asks you to confirm/);
  }
});

test('both pages say that the owner invites, removes, and must hand the household over', () => {
  const terms = JSON.stringify(TERMS_OF_USE).toLowerCase();
  for (const words of [privacySection('People you invite'), terms]) {
    assert.match(words, /only the owner can invite people or remove them/);
    assert.match(words, /can make another caregiver in the household the owner/);
    assert.match(words, /must do so before leaving/);
    assert.doesNotMatch(words, /longest|anyone in the household can invite/);
  }
});

// Every shown copy is compared, so a second one, shown or hidden, cannot stand in for a wrong one.
test('the privacy policy names each company that handles a message sent to us', () => {
  assert.deepEqual(shownWords(PrivacyScreen).match(/If you email us[^.]*\./g), [
    'If you email us, your message is received and forwarded by Cloudflare, and then handled by Google, which provides our mailbox.',
  ]);
});

test('the privacy policy says once where to ask for a copy', () => {
  const words = privacySection('Copies, corrections and deletion');
  assert.equal(words.split(CONTACT_EMAIL).length - 1, 1);
});

/** What a reader of a page sees, without the markup. */
function shownWords(screen: typeof PrivacyScreen): string {
  return renderToStaticMarkup(createElement(screen)).replace(/<[^>]*>/g, ' ');
}

/** The ways these pages have committed the person running the site to act, or set him a time. */
const COMMITMENTS = [
  /\bwe will\b|\bwe’ll\b|\bwe shall\b/i,
  /\bwe (email|treat|work to)\b/i,
  /\bat least \d+ days\b|\bup to \d+ days\b|\bwithin\b|\bdays before\b|\bis then gone\b/i,
  /\bwrite to us\b|\bask us to delete\b/i,
  /\bif we end the service\b|\bhe looks only\b/i,
  /\bother households cannot\b|\bincluding us, can\b/i,
  /\bnew version is posted\b/i,
];

test('neither page commits the person running the site to act or to a time', () => {
  for (const { route, screen } of PAGES) {
    const shown = shownWords(screen);
    for (const commitment of COMMITMENTS) {
      assert.doesNotMatch(shown, commitment, `/${route}`);
    }
  }
});

// Every match is compared, so a second copy, shown or hidden, cannot stand in for a wrong one.
test('both pages are in effect from the day their wording last changed', () => {
  for (const { route, screen } of PAGES) {
    const dates = shownWords(screen).match(/In effect from\s+\w+ \d+, \d{4}/g) ?? [];
    assert.deepEqual(
      dates.map((words) => words.replace(/\s+/g, ' ')),
      ['In effect from December 30, 2026'],
      `/${route}`,
    );
  }
});

test('the pages give contact@didsheeat.com wherever they say where to write', () => {
  for (const [screen, times] of [
    [PrivacyScreen, 3],
    [TermsScreen, 2],
  ] as const) {
    const shown = shownWords(screen).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g);
    assert.deepEqual(shown, Array(times).fill('contact@didsheeat.com'));
  }
});

/** Fails unless each sentence stands in the named section of a page. */
function assertSays(words: typeof PRIVACY_POLICY, heading: string, sentences: string[]): void {
  const section = words.sections.find((candidate) => candidate.heading === heading);
  const said = [...(section?.paragraphs ?? []), ...(section?.bullets ?? [])];
  const all = [...said, ...(section?.closing ?? [])].join('\n');
  for (const sentence of sentences) {
    assert.ok(all.includes(sentence), `not said under “${heading}”: ${sentence}`);
  }
}

test('the terms keep what protects the person who runs the site', () => {
  assertSays(TERMS_OF_USE, 'The service', [
    'We may change, limit, suspend or end the service, or any part of it, at any time and without notice.',
    'we cannot promise records will never be lost',
  ]);
  assertSays(TERMS_OF_USE, 'Ending your use', [
    'We may suspend or close an account that breaks these terms or puts the service or other people at risk.',
    'To delete your account, go to Settings and choose “Delete my account”.',
  ]);
  assertSays(TERMS_OF_USE, 'No warranty', [
    '“as is” and “as available”, without warranties of any kind, express or implied',
    'including fitness for a particular purpose, accuracy and non-infringement',
  ]);
  assertSays(TERMS_OF_USE, 'Limit of liability', [
    'our total liability to you for anything to do with the service is limited to the amount you paid us',
    'The service is free, so that amount is zero.',
    'None of this limits liability for gross negligence',
  ]);
  assertSays(TERMS_OF_USE, 'Governing law', [
    'The law of the State of Michigan, United States, governs these terms.',
  ]);
  assertSays(TERMS_OF_USE, 'Changes to these terms', [
    'We may change these terms at any time. The date at the top shows the latest version.',
    'the new terms apply',
  ]);
});

test('the privacy policy keeps how to delete, how to ask, how long and what may change', () => {
  const deletion = 'go to Settings and choose “Delete my account”.';
  assertSays(PRIVACY_POLICY, 'The short version', [deletion]);
  assertSays(PRIVACY_POLICY, 'Deleting your account', [
    deletion,
    'When you delete an entry, its contents are erased.',
    'Deleted information can remain in our backups, which are kept for about 30 days.',
  ]);
  assertSays(PRIVACY_POLICY, 'Copies, corrections and deletion', [
    `To ask for a copy of your information, a correction or deletion, write to ${CONTACT_EMAIL}.`,
  ]);
  assertSays(PRIVACY_POLICY, 'Companies that help run the service', [
    'Microsoft Azure hosts the server and database in the United States.',
    'Cloudflare sits between your device and our server',
    'Cloudflare can technically read it as it passes through',
    'Resend sends our email using Amazon Web Services.',
    'If you email us, your message is received and forwarded by Cloudflare, and then handled by Google, which provides our mailbox.',
    'Microsoft Azure and Cloudflare also see your IP address',
    'Our server also uses your IP address',
  ]);
  assertSays(PRIVACY_POLICY, 'What is stored', ['Some of this is health information']);
  assertSays(PRIVACY_POLICY, 'Cookies, ads and tracking', ['We do not sell your information.']);
  assertSays(PRIVACY_POLICY, 'What the person running it can read', [
    'He may look to fix a problem',
  ]);
  assertSays(PRIVACY_POLICY, 'Legal demands', [
    'If a court order or law requires us to hand over information, we have to comply.',
  ]);
  assertSays(PRIVACY_POLICY, 'Children', [
    'is not directed at children',
    'at least 13',
    'We may delete an account that a child under 13 has created.',
  ]);
  assertSays(PRIVACY_POLICY, 'Changes to this policy', [
    'We may change this policy at any time. The date at the top shows the latest version.',
  ]);
});
