import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTACT_EMAIL, type LegalDocument } from './document.ts';
import { PRIVACY_POLICY } from './privacy-text.ts';
import { TERMS_OF_USE } from './terms-text.ts';

// Every disclosure and protection, a sentence at a time, so that one dropped from the wording is
// missed here. What only explains how the app works is not listed.

/** The words that stand before the first section of each page, under no heading. */
const INTRO = 'Before the first section';

const PRIVACY_SENTENCES: Record<string, readonly string[]> = {
  [INTRO]: ['The iPhone app is not available yet.'],
  'The short version': [
    'What we keep: your email address, your baby’s name, their birth date, due date and sex if you add them, and what you log.',
    'Who can see it: the people in your household.',
    'The one person who runs Did She Eat can technically read it too, and so can the companies that carry it for us (see below).',
    'Do we sell it? No.',
    'There are no ads and no tracking.',
    'If someone else is in your household, the baby’s records stay with them.',
    'Who we are: Joshua Kindy, one person, not a company.',
    `Write to ${CONTACT_EMAIL}.`,
  ],
  'Who runs Did She Eat': [
    '“We” means him.',
    'This policy covers the Did She Eat website at didsheeat.com and, later, its iPhone app; “the app” below means either',
  ],
  'What is stored': [
    'We store what you give us so that the tracker can work:',
    'With each entry and timer: your time zone’s difference from standard time, so “today” is right for you.',
    'If you start signing up but do not confirm, or someone invites you, we hold your email address',
  ],
  'Signing in with Google': [
    'You sign in with your email address and a password.',
    'If you choose Google, your browser goes to Google’s own page, where Google’s privacy policy and cookies apply.',
    'We do not ask for your name, your photo, your contacts or anything else in your Google account.',
  ],
  'People you invite': [
    'Everyone in your household sees everything recorded there, each other’s email addresses, when each person joined and who the owner is.',
    'If you invite someone, the invitation shows them your email address.',
    'If you leave or are removed, you can no longer see the household’s records, and what you logged stays there.',
    'Each household has one owner: at first, the person who started it.',
    'Only invite people who should see that baby’s records.',
  ],
  'On your device': [
    'The app keeps these on your device:',
    'The website keeps them in your browser’s storage; that is not a cookie.',
    'Anyone who can use your unlocked device may be able to see your household’s records.',
  ],
  'Cookies, ads and tracking': [
    'We do not use cookies.',
    'We show no ads and put no advertising or analytics trackers in the app.',
    'We use it only to run, protect and repair the service.',
    'We do not add other companies’ tracking or advertising code.',
  ],
  'What the person running it can read': [
    'Did She Eat is run by one person.',
    'He is technically able to read what you record, because it is not locked with a key only you hold.',
  ],
  'Companies that help run the service': [
    'These companies handle information so that the service can run:',
    'It receives the address and the message and keeps a copy for a limited time (30 days when this was written).',
    'Some of its servers are outside the United States.',
  ],
  'If you are outside the United States': [
    'Did She Eat is run from the United States and your information is stored there.',
    'Privacy law there may protect you less than the law where you live.',
  ],
  'Deleting your account': [
    'If you are the owner of a household with other caregivers in it, you must first make one of them the owner.',
    'If other caregivers remain, the household and everything recorded in it, including entries you made, stay with them.',
    'Entries you logged that stay with the household no longer show who logged them.',
    'If you were the only caregiver, the household and everything recorded in it are deleted.',
    'We keep only a marker saying it was deleted',
    'Deleting your account does not erase copies other people have made for themselves, such as a screenshot.',
  ],
  'Copies, corrections and deletion': ['There is no way to download your records yet.'],
  Children: [
    'It holds information about babies, entered by the people who care for them.',
    'We do not ask your age.',
    'The baby does not have an account; you keep records about them.',
  ],
  'Not medical advice': [
    'Did She Eat keeps a record.',
    'It is not medical advice and not a medical device.',
    'It is not intended to diagnose, treat, cure or prevent any condition.',
    'In an emergency, call your local emergency number.',
  ],
  Contact: [`Questions or requests about your information go to ${CONTACT_EMAIL}.`],
};

const TERMS_SENTENCES: Record<string, readonly string[]> = {
  [INTRO]: [
    'The iPhone app is not available yet.',
    '“We” means him.',
    'These terms cover your use of the Did She Eat website at didsheeat.com and, later, its iPhone app; “the app” below means either',
    'By creating an account or using the service you agree to them.',
    'If you do not agree, do not use it.',
  ],
  'The service': [
    'If something matters, such as a weight from the clinic, keep a copy somewhere else too.',
  ],
  'Who may use it': [
    'Did She Eat is for parents and other caregivers.',
    'Only record a baby you care for, and only invite people who should see that baby’s records.',
    'We do not ask your age.',
    'We may delete an account that a child under 13 has created.',
    'The baby does not have an account; you keep records about them.',
    'You sign in with your email address and a password.',
    'You are responsible for what you do with that account, and for what others do if you share your password.',
  ],
  'Acceptable use': [
    'Do not:',
    'break the law or harm anyone with the service;',
    'reach, or try to reach, an account or household that is not yours;',
    'try to break, overload or find ways into the service;',
    'send invitations or other email to people who would not want them;',
    'put anything in it that is unlawful or that you have no right to share.',
    `If you find a security problem, please tell us privately at ${CONTACT_EMAIL}.`,
  ],
  'Not medical advice': [
    'Did She Eat keeps a record.',
    'It does not give medical advice, and it cannot tell you whether your baby is getting enough or is well.',
    'Entries, totals and timers can be wrong or missing.',
    'If something worries you, trust that and call your baby’s doctor, nurse or midwife, even if the numbers look fine.',
    'In an emergency, call your local emergency number.',
    'Do not use it as the only basis for a medical decision.',
    'It is not intended to diagnose, treat, cure or prevent any condition.',
  ],
  'Your entries and privacy': [
    'We do not claim ownership of what you record.',
    'Entries belong to the household: every caregiver in it can see them.',
    'If others remain in the household when you leave, are removed or delete your account, the entries stay with them and you lose access.',
    'You allow us to store what you record, copy it and show it to your household as needed to run the service.',
    'The privacy policy at didsheeat.com/privacy says how information is handled.',
  ],
  'Ending your use': [
    'You can stop at any time.',
    'Each household has one owner: at first, the person who started it.',
  ],
  'The source code': [
    'The source code of Did She Eat is published at github.com/kindyj/didsheeat under the GNU Affero General Public License, version 3 (AGPL-3.0).',
    'That licence covers the code.',
    'These terms cover the service we run, and take away none of the rights the licence gives you to the code.',
  ],
  'Limit of liability': [
    'Did She Eat is free and run by one person.',
    'It does not limit any claim that belongs to a child.',
  ],
  'Governing law': [
    'If the law where you live gives you consumer rights that cannot be waived, you keep them.',
  ],
  'Changes to these terms': ['If you do not agree, you can delete your account.'],
  Contact: [`Questions about these terms go to ${CONTACT_EMAIL}.`],
};

/** The sentences that a page no longer says where they belong. */
function missing(page: LegalDocument, wanted: Record<string, readonly string[]>): string[] {
  return Object.entries(wanted).flatMap(([heading, sentences]) => {
    const section = page.sections.find((candidate) => candidate.heading === heading);
    const words =
      heading === INTRO
        ? page.intro
        : [
            ...(section?.paragraphs ?? []),
            ...(section?.bullets ?? []),
            ...(section?.closing ?? []),
          ];
    const said = words.join('\n');
    return sentences.filter((sentence) => !said.includes(sentence));
  });
}

test('the privacy policy keeps every disclosure, sentence by sentence', () => {
  assert.deepEqual(missing(PRIVACY_POLICY, PRIVACY_SENTENCES), []);
  const stored = PRIVACY_POLICY.sections.find(({ heading }) => heading === 'What is stored');
  // The whole item, because longer ones also speak of an email address.
  assert.ok(stored?.bullets?.includes('Your email address.'));
});

test('the terms keep every disclosure and protection, sentence by sentence', () => {
  assert.deepEqual(missing(TERMS_OF_USE, TERMS_SENTENCES), []);
});
