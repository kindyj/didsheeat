import {
  ACCOUNT_DELETION,
  AVAILABILITY_NOTICE,
  CONTACT_EMAIL,
  COVERAGE,
  MINIMUM_AGE,
  OPERATOR,
  SERVICE_END,
  WAYS_TO_SIGN_IN,
  type LegalDocument,
} from './document.ts';

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy policy',
  intro: [AVAILABILITY_NOTICE],
  sections: [
    {
      heading: 'The short version',
      paragraphs: [],
      bullets: [
        'What we keep: your email address, your baby’s name, their birth date, due date and sex if you add them, and what you log.',
        'Who can see it: the people in your household. The one person who runs Did She Eat can technically read it too, and so can the companies that carry it for us (see below).',
        'Do we sell it? No. There are no ads and no tracking.',
        'How to delete it: go to Settings and choose “Delete my account”, or write to us. If someone else is in your household, the baby’s records stay with them.',
        `Who we are: Joshua Kindy, one person, not a company. Write to ${CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: 'Who runs Did She Eat',
      paragraphs: [
        OPERATOR,
        `Did She Eat is a free tracker for a baby’s feedings, pumping, diapers and weigh-ins. This policy covers ${COVERAGE}. It says what is stored, who handles it and how to delete it.`,
      ],
    },
    {
      heading: 'What is stored',
      paragraphs: ['We store what you give us so that the tracker can work:'],
      bullets: [
        'Your email address.',
        'Your password, if you have one, scrambled so that nobody, including us, can read it back.',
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
      ],
      closing: [
        'Some of this is health information: about the baby and, for breastfeeding and pumping, about the person feeding or pumping. We treat all of it with the same care.',
        'If you start signing up but do not confirm, or someone invites you, we hold your email address (and, for a sign-up, the scrambled password) until the link expires and is cleared.',
      ],
    },
    {
      heading: 'Signing in with Google',
      paragraphs: [
        WAYS_TO_SIGN_IN,
        'If you choose Google, your browser goes to Google’s own page, where Google’s privacy policy and cookies apply. Google learns that you are signing in to Did She Eat, even if you do not finish. We do not send Google anything you record.',
        'We ask Google only for your email address and the number that identifies your Google account, and we store both. We do not ask for your name, your photo, your contacts or anything else in your Google account.',
        'Google also tells us whether it has verified that address and whether it belongs to a work or school account. We use that to sign you in and do not keep it.',
        'If you already have an account with a password and sign in with a Google account at the same address, the two are joined: your old password stops working, every device that was signed in is signed out, and we email you to say so. You can set a new password with “Forgot your password?”; doing that removes the Google link until you next sign in with Google, which ends that password again.',
        'We join accounts this way only for Gmail addresses and for Google work or school addresses. If your account has a password and any other kind of address, you cannot open it with Google: sign in with your password.',
      ],
    },
    {
      heading: 'People you invite',
      paragraphs: [
        'Everyone in your household sees everything recorded there, each other’s email addresses, when each person joined and who the owner is. If you invite someone, the invitation shows them your email address. If you leave or are removed, you can no longer see the household’s records, and what you logged stays there. Other households cannot see any of it.',
        'Each household has one owner: at first, the person who started it. Only the owner can invite people or remove them. The owner can make another caregiver in the household the owner, and must do so before leaving, joining another household or deleting their account while other people are in it. If you do not see a way to do that in Settings, write to us.',
        'Only invite people who should see that baby’s records.',
      ],
    },
    {
      heading: 'On your device',
      paragraphs: ['The app keeps these on your device:'],
      bullets: [
        'The code that keeps you signed in. If you sign out without a connection, it stays until our server has been told.',
        'Choices you make in the app: dark or light, ounces or millilitres, kilograms or pounds for weigh-ins, and which baby you last switched to.',
        'The website’s own files (its pages, code and pictures), kept by your browser so the app can open when the connection is poor. They hold none of your records.',
        'While you sign in with Google: three random codes, kept in that browser tab only. They are removed when Google sends you back to finish signing in, or when you close the tab.',
      ],
      closing: [
        'The website keeps them in your browser’s storage; that is not a cookie.',
        'The app does not save your entries for use without a connection, so it needs one to load them and to save new ones. Anyone who can use your unlocked device may be able to see your household’s records.',
      ],
    },
    {
      heading: 'Cookies, ads and tracking',
      paragraphs: [
        'We do not use cookies.',
        'We show no ads and put no advertising or analytics trackers in the app. We do not sell your information. We use it only to run, protect and repair the service. We do not add other companies’ tracking or advertising code.',
      ],
    },
    {
      heading: 'What the person running it can read',
      paragraphs: [
        'Did She Eat is run by one person. He is technically able to read what you record, because it is not locked with a key only you hold. He looks only when it is needed to fix a problem, keep the service safe, answer a request from you, or obey the law.',
      ],
    },
    {
      heading: 'Companies that help run the service',
      paragraphs: ['These companies handle information so that the service can run:'],
      bullets: [
        'Microsoft Azure hosts the server and database in the United States.',
        'Cloudflare sits between your device and our server and protects the site. What you send is encrypted on the way, but Cloudflare can technically read it as it passes through, including entries and your password as you sign in. Some of its servers are outside the United States.',
        'Resend sends our email using Amazon Web Services. It receives the address and the message and keeps a copy for a limited time (30 days when this was written).',
        'If you email us, your message is handled by Google, which provides our mailbox.',
        'If you sign in with Google, Google tells us your email address and the number that identifies your Google account (see “Signing in with Google”).',
      ],
      closing: [
        'Microsoft Azure and Cloudflare also see your IP address and what kind of browser or device you use, and may keep logs of it. Our server also uses your IP address, held briefly in memory, to limit repeated attempts to sign in, sign up, reset a password or send invitations.',
      ],
    },
    {
      heading: 'If you are outside the United States',
      paragraphs: [
        'Did She Eat is run from the United States and your information is stored there. Privacy law there may protect you less than the law where you live.',
      ],
    },
    {
      heading: 'Deleting your account',
      paragraphs: [
        ACCOUNT_DELETION,
        'Deleting your account removes your email address, scrambled password, Google account number and sign-ins. If you are the owner of a household with other caregivers in it, you must first make one of them the owner. If other caregivers remain, the household and everything recorded in it, including entries you made, stay with them. Entries you logged that stay with the household no longer show who logged them. If you were the only caregiver, the household and everything recorded in it are deleted. The same happens if you are the only caregiver and you accept an invitation to join another household; the app asks you to confirm first.',
        'When you delete an entry, its contents are erased. We keep only a marker saying it was deleted, so your other devices remove it too.',
        'Deleted information can remain in our backups for up to 30 days, and is then gone.',
        'Deleting your account does not erase copies other people have made for themselves, such as a screenshot.',
      ],
    },
    {
      heading: 'Copies, corrections and deletion',
      paragraphs: [
        'There is no way to download your records yet.',
        `To ask for a copy of your information, a correction or deletion, write to ${CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: 'If the service ends',
      paragraphs: [SERVICE_END],
    },
    {
      heading: 'Legal demands and security',
      paragraphs: [
        'If a court order or law requires us to hand over information, we have to comply.',
        'If someone gets unauthorised access to your information, we will tell you as the law requires.',
      ],
    },
    {
      heading: 'Children',
      paragraphs: [
        'Did She Eat is for parents and other caregivers and is not directed at children. It holds information about babies, entered by the people who care for them.',
        MINIMUM_AGE,
      ],
    },
    {
      heading: 'Not medical advice',
      paragraphs: [
        'Did She Eat keeps a record. It is not medical advice and not a medical device. It is not intended to diagnose, treat, cure or prevent any condition. In an emergency, call your local emergency number.',
      ],
    },
    {
      heading: 'Changes to this policy',
      paragraphs: [
        'When this policy changes, the new version is posted on this page with a new date.',
      ],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions or requests about your information go to ${CONTACT_EMAIL}.`],
    },
  ],
};
