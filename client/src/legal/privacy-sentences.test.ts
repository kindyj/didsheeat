import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CONTACT_EMAIL } from './document.ts';
import { INTRO, missingSentences } from './missing-sentences.ts';
import { PRIVACY_POLICY } from './privacy-text.ts';

// Every disclosure, a whole sentence at a time, so that a sentence or a clause cut from the wording
// is missed here. What only explains how the app works is not listed, and neither is a whole
// sentence that legal.test.ts already quotes.

const SENTENCES: Record<string, readonly string[]> = {
  [INTRO]: ['You can create an account on the website.', 'The iPhone app is not available yet.'],
  'The short version': [
    'What we keep: your email address, your baby’s name, their birth date, due date and sex if you add them, and what you log.',
    'Who can see it: the people in your household.',
    'The one person who runs Did She Eat can technically read it too, and so can the companies that carry it for us (see below).',
    'Do we sell it? No.',
    'There are no ads and no tracking.',
    'How to delete it: go to Settings and choose “Delete my account”.',
    'If someone else is in your household, the baby’s records stay with them.',
    'Who we are: Joshua Kindy, one person, not a company.',
    `Write to ${CONTACT_EMAIL}.`,
  ],
  'Who runs Did She Eat': [
    'Did She Eat is run by Joshua Kindy, an individual in Michigan, United States, not a company.',
    '“We” means him.',
    'This policy covers the Did She Eat website at didsheeat.com and, later, its iPhone app; “the app” below means either.',
  ],
  'What is stored': [
    'We store what you give us so that the tracker can work:',
    'Your password, if you have one, scrambled.',
    'If you sign in with Google: the number Google uses to identify your Google account.',
    'A baby’s name, their date of birth, the date they were due and their sex, if you choose to give them, when the baby was added and when these details were last changed.',
    'Feeding entries: breast (side and duration) or bottle (breast milk, formula or fortified breast milk, the amount, whether the milk came from the freezer and, for fortified breast milk, the recipe it was made by).',
    'Pumping entries: the amount from each side, how much was frozen, and the duration.',
    'Diaper entries: wet, dirty or both.',
    'Weigh-in entries: the baby’s weight, and whether the baby was clothed or unclothed.',
    'Any note you add to an entry.',
    'With each entry: when it happened, which baby it is about (except for pumping), when it was last changed and which caregiver recorded it.',
    'With each entry and timer: your time zone’s difference from standard time, so “today” is right for you.',
    'Feeding and pumping timers while they are running: when each one started and was last changed and, for a feeding, which baby, which side and whether you switched sides.',
    'A baby’s feeding schedule, if one is set: the amount, how much it goes up and on which days, any maximum, whether it is paused, how many feedings a day, when it was set and last changed, and your time zone’s difference from standard time when it was set.',
    'Your household: which caregivers are in it, when it was created, when each caregiver joined, which of them is its owner, a setting for metric or US units and, if one is set, its recipe for fortified breast milk and when that was last changed.',
    'The email address of each person you invite, and that you invited them.',
    'A scrambled code that keeps you signed in, and scrambled codes for confirmation, password-reset and invitation links.',
    'Some of this is health information: about the baby and, for breastfeeding and pumping, about the person feeding or pumping.',
    'If you start signing up but do not confirm, or someone invites you, we hold your email address (and, for a sign-up, the scrambled password) until the link expires and is cleared.',
  ],
  'Signing in with Google': [
    'You sign in with your email address and a password.',
    'Where the website shows a Google button, you may be able to use your Google account instead.',
    'If your email address already has an account here, we may ask for its password.',
    'If you choose Google, your browser goes to Google’s own page, where Google’s privacy policy and cookies apply.',
    'Google learns that you are signing in to Did She Eat, even if you do not finish.',
    'We do not send Google anything you record.',
    'We ask Google only for your email address and the number that identifies your Google account, and we store both.',
    'We do not ask for your name, your photo, your contacts or anything else in your Google account.',
    'Google also tells us whether it has verified that address and whether it belongs to a work or school account.',
    'We use that to sign you in and do not keep it.',
    'If you already have an account with a password and sign in with a Google account at the same address, the two are joined: your old password stops working and every device that was signed in is signed out.',
    'You can set a new password with “Forgot your password?”; doing that removes the Google link until you next sign in with Google, which ends that password again.',
    'We join accounts this way only for Gmail addresses and for Google work or school addresses.',
    'If your account has a password and any other kind of address, you cannot open it with Google: sign in with your password.',
  ],
  'People you invite': [
    'Everyone in your household sees everything recorded there, each other’s email addresses, when each person joined and who the owner is.',
    'If you invite someone, the invitation shows them your email address.',
    'If you leave or are removed, you can no longer see the household’s records, and what you logged stays there.',
    'Each household has one owner: at first, the person who started it.',
    'Only the owner can invite people or remove them.',
    'The owner can make another caregiver in the household the owner, and must do so before leaving, joining another household or deleting their account while other people are in it.',
    'Only invite people who should see that baby’s records.',
  ],
  'On your device': [
    'The app keeps these on your device:',
    'The code that keeps you signed in.',
    'If you sign out without a connection, it stays until our server has been told.',
    'Choices you make in the app: dark or light, ounces or millilitres, kilograms or pounds for weigh-ins, and which baby you last switched to.',
    'The website’s own files (its pages, code and pictures), kept by your browser so the app can open when the connection is poor.',
    'They hold none of your records.',
    'While you sign in with Google: three random codes, kept in that browser tab only.',
    'They are removed when Google sends you back to finish signing in, or when you close the tab.',
    'The website keeps them in your browser’s storage; that is not a cookie.',
    'The app does not save your entries for use without a connection, so it needs one to load them and to save new ones.',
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
    'He may look to fix a problem, keep the service safe, answer a request from you, or obey the law.',
  ],
  'Companies that help run the service': [
    'These companies handle information so that the service can run:',
    'Cloudflare sits between your device and our server and protects the site.',
    'What you send is encrypted on the way, but Cloudflare can technically read it as it passes through, including entries and your password as you sign in.',
    'Some of its servers are outside the United States.',
    'It receives the address and the message and keeps a copy for a limited time (30 days when this was written).',
    'If you sign in with Google, Google tells us your email address and the number that identifies your Google account (see “Signing in with Google”).',
    'Microsoft Azure and Cloudflare also see your IP address and what kind of browser or device you use, and may keep logs of it.',
    'Our server also uses your IP address, held briefly in memory, to limit repeated attempts to sign in, sign up, reset a password or send invitations.',
  ],
  'If you are outside the United States': [
    'Did She Eat is run from the United States and your information is stored there.',
    'Privacy law there may protect you less than the law where you live.',
  ],
  'Deleting your account': [
    'To delete your account, go to Settings and choose “Delete my account”.',
    'Deleting your account removes your email address, scrambled password, Google account number and sign-ins.',
    'If you are the owner of a household with other caregivers in it, you must first make one of them the owner.',
    'If other caregivers remain, the household and everything recorded in it, including entries you made, stay with them.',
    'Entries you logged that stay with the household no longer show who logged them.',
    'If you were the only caregiver, the household and everything recorded in it are deleted.',
    'The same happens if you are the only caregiver and you accept an invitation to join another household; the app asks you to confirm first.',
    'We keep only a marker saying it was deleted, so your other devices remove it too.',
    'Deleting your account does not erase copies other people have made for themselves, such as a screenshot.',
  ],
  'Copies, corrections and deletion': ['There is no way to download your records yet.'],
  Children: [
    'Did She Eat is for parents and other caregivers and is not directed at children.',
    'It holds information about babies, entered by the people who care for them.',
    'We do not ask your age.',
    'We may delete an account that a child under 13 has created.',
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

test('the privacy policy keeps every disclosure, sentence by sentence', () => {
  assert.deepEqual(missingSentences(PRIVACY_POLICY, SENTENCES), []);
  const stored = PRIVACY_POLICY.sections.find(({ heading }) => heading === 'What is stored');
  // The whole item, because longer ones also speak of an email address.
  assert.ok(stored?.bullets?.includes('Your email address.'));
});
