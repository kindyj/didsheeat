import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTACT_EMAIL } from './document.ts';
import { INTRO, missingSentences } from './missing-sentences.ts';
import { TERMS_OF_USE } from './terms-text.ts';

// Every disclosure and protection, a whole sentence at a time, so that a sentence or a clause cut
// from the wording is missed here. What only explains how the app works is not listed, and neither
// is a whole sentence that legal.test.ts already quotes.

const SENTENCES: Record<string, readonly string[]> = {
  [INTRO]: [
    'You can create an account on the website.',
    'The iPhone app is not available yet.',
    'Did She Eat is run by Joshua Kindy, an individual in Michigan, United States, not a company.',
    '“We” means him.',
    'These terms cover your use of the Did She Eat website at didsheeat.com and, later, its iPhone app; “the app” below means either.',
    'By creating an account or using the service you agree to them.',
    'If you do not agree, do not use it.',
  ],
  'The service': [
    'It can have faults or be unavailable, and we cannot promise records will never be lost.',
    'If something matters, such as a weight from the clinic, keep a copy somewhere else too.',
  ],
  'Who may use it': [
    'Did She Eat is for parents and other caregivers.',
    'Only record a baby you care for, and only invite people who should see that baby’s records.',
    'We do not ask your age.',
    'We may delete an account that a child under 13 has created.',
    'The baby does not have an account; you keep records about them.',
    'You sign in with your email address and a password.',
    'Where the website shows a Google button, you may be able to use your Google account instead.',
    'If your email address already has an account here, we may ask for its password.',
    'Keep your password private.',
    'If you sign in with Google, keep your Google account secure too.',
    'Tell us if you think someone else is using your Did She Eat account.',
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
    'If you are its only caregiver, the entries are deleted when you delete your account, and when you accept an invitation to join another household; the app asks you to confirm first.',
    'You allow us to store what you record, copy it and show it to your household as needed to run the service.',
    'The privacy policy at didsheeat.com/privacy says how information is handled.',
  ],
  'Ending your use': [
    'You can stop at any time.',
    'Each household has one owner: at first, the person who started it.',
    'Only the owner can invite people or remove them.',
    'The owner can make another caregiver in the household the owner, and must do so before leaving, joining another household or deleting their account while other people are in it.',
  ],
  'The source code': [
    'The source code of Did She Eat is published at github.com/kindyj/didsheeat under the GNU Affero General Public License, version 3 (AGPL-3.0).',
    'That licence covers the code.',
    'These terms cover the service we run, and take away none of the rights the licence gives you to the code.',
  ],
  'No warranty': [
    'The service is provided free, “as is” and “as available”, without warranties of any kind, express or implied, including fitness for a particular purpose, accuracy and non-infringement.',
  ],
  'Limit of liability': [
    'Did She Eat is free and run by one person.',
    'So, to the fullest extent the law allows, our total liability to you for anything to do with the service is limited to the amount you paid us to use it.',
    'None of this limits liability for gross negligence, wilful misconduct or fraud, for death or personal injury caused by negligence where the law forbids limiting it, or any other liability or right the law does not let us limit.',
    'It does not limit any claim that belongs to a child.',
  ],
  'Governing law': [
    'If the law where you live gives you consumer rights that cannot be waived, you keep them.',
  ],
  'Changes to these terms': [
    'If you do not agree, you can delete your account.',
    'If you keep using the service after the change takes effect, the new terms apply.',
  ],
  Contact: [`Questions about these terms go to ${CONTACT_EMAIL}.`],
};

test('the terms keep every disclosure and protection, sentence by sentence', () => {
  assert.deepEqual(missingSentences(TERMS_OF_USE, SENTENCES), []);
});
