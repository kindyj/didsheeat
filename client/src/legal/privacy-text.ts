import {
  BUILDING_NOTICE,
  CONTACT_EMAIL,
  COVERAGE,
  OPERATOR,
  type LegalDocument,
} from './document.ts';

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy policy',
  intro: [BUILDING_NOTICE],
  sections: [
    {
      heading: 'The short version',
      paragraphs: [],
      bullets: [
        'What we keep: your email address, your baby’s name, their birth date if you add it, and what you log.',
        'Who can see it: the people in your household. The one person who runs Did She Eat can technically read it too, and so can the companies that carry it for us (see below).',
        'Do we sell it? No. There are no ads and no tracking.',
        'How to delete it: Settings, then “Delete account”. If someone else is in your household, the baby’s records stay with them.',
        `Who we are: one person, not a company. Write to ${CONTACT_EMAIL}.`,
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
        'Your password, scrambled so that nobody, including us, can read it back.',
        'A baby’s name and, if you choose to give it, date of birth.',
        'Feeding entries: breast (side and duration) or bottle (breast milk or formula, and the amount).',
        'Pumping entries: the amount from each side and the duration.',
        'Diaper entries: wet, dirty or both.',
        'Weigh-in entries: the baby’s weight.',
        'Any note you add to an entry.',
        'With each entry: when it happened, when it was last changed and which caregiver recorded it.',
        'Your time zone’s difference from standard time, so “today” is right for you.',
        'Feeding and pumping timers while they are running.',
        'Your household: which caregivers are in it, when it was created, when each caregiver joined and whether it shows metric or US units.',
        'The email addresses of people you invite.',
        'A scrambled code that keeps you signed in, and scrambled codes for confirmation, password-reset and invitation links.',
      ],
      closing: [
        'Some of this is health information: about the baby and, for breastfeeding and pumping, about the person feeding or pumping. We treat all of it with the same care.',
        'If you start signing up but do not confirm, or someone invites you, we hold your email address (and, for a sign-up, the scrambled password) until the link expires and is cleared.',
      ],
    },
    {
      heading: 'People you invite',
      paragraphs: [
        'Everyone in your household sees everything recorded there, each other’s email addresses and when each person joined. If you invite someone, the invitation shows them your email address. Anyone in the household can invite someone else. The person who has been in the household longest can remove the others. If you leave or are removed, you can no longer see the household’s records, and what you logged stays there. Other households cannot see any of it.',
        'Only invite people who should see that baby’s records.',
      ],
    },
    {
      heading: 'On your device',
      paragraphs: [
        'The app keeps a copy of entries on your device so you can keep logging when the connection is poor. If you remove the iPhone app or clear your browser’s storage before they are sent, those entries can be lost. Anyone who can use your unlocked device may be able to see them.',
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
        'Did She Eat is run by one person. That person is technically able to read what you record, because it is not locked with a key only you hold. They look only when it is needed to fix a problem, keep the service safe, answer a request from you, or obey the law.',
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
        'To delete your account, go to Settings, then “Delete account”.',
        'Deleting your account removes your email address, scrambled password and sign-ins. If other caregivers remain, the household and everything recorded in it, including entries you made, stay with them. Entries you logged that stay with the household no longer show who logged them. If you were the only caregiver, the household and all its entries are deleted. The same happens if you are the only caregiver and you accept an invitation to join another household; the app asks you to confirm first.',
        'When you delete an entry, its contents are erased. We keep only a marker saying it was deleted, so your other devices remove it too.',
        'Deleted information can remain in our backups for up to 30 days, and is then gone.',
        'Deleting your account does not erase copies already saved on other people’s devices.',
        `If you cannot do this yourself, write to ${CONTACT_EMAIL}.`,
      ],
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
        'Did She Eat is for parents and other caregivers and is not directed at children. It holds information about babies, entered by the people who care for them. Babies have no account.',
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
    {
      heading: 'Not settled yet',
      paragraphs: ['These are still being decided, and this page will say before accounts open:'],
      bullets: [
        'What happens to your records if the service closes or changes hands, and how much notice you get.',
        'Whether you can download your records.',
        'The minimum age for an account.',
        'Whether we email you about important changes.',
        'How quickly we answer a request for a copy, a correction or deletion.',
      ],
    },
  ],
};
