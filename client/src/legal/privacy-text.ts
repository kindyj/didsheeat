import { CONTACT_EMAIL, type LegalDocument } from './document.ts';

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy policy',
  intro: [
    'Did She Eat is a free tracker for a baby’s feedings, pumping, diapers and weigh-ins, on didsheeat.com and as an iPhone app. This policy says what it stores, who handles it and how to delete it. “We” means the owner of Did She Eat, who runs it.',
  ],
  sections: [
    {
      heading: 'What is stored',
      paragraphs: ['We store what you give us so that the tracker can work:'],
      bullets: [
        'Your email address, and your password only as a one-way hash, never the password itself.',
        'A baby’s name and, if you choose to give it, date of birth.',
        'Feeding entries: breast (side and duration) or bottle (breast milk or formula, and the amount).',
        'Pumping entries: the amount from each side and the duration.',
        'Diaper entries: wet, dirty or both.',
        'Weigh-in entries: the baby’s weight.',
        'Any note you add to an entry.',
        'With each entry: when it happened, your device’s time offset from UTC, when it was last changed and which caregiver recorded it.',
        'Feeding and pumping timers while they are running.',
        'Your household: which caregivers are in it, the email addresses it invites and whether it shows metric or US units.',
        'Sign-in tokens, and only as hashes.',
      ],
    },
    {
      heading: 'What is kept on your device',
      paragraphs: [
        'The iPhone app and the website keep your sign-in token on your device. They also keep entries there, including ones not yet sent, so that nothing is lost when the connection is poor. Signing in does not use cookies. The companies that host and deliver the site may set technical cookies needed to do that.',
      ],
    },
    {
      heading: 'No ads or tracking',
      paragraphs: [
        'There are no ads, trackers or analytics, and no third-party software kits that see your entries. We do not sell your information, and we use it only to run, protect and repair the service.',
      ],
    },
    {
      heading: 'Who can see your entries',
      paragraphs: [
        'Entries are shared with the caregivers in your household, who join by invitation, and with no other households or advertisers. Those caregivers can see what you record and may see your email address. Invite only people you trust. Someone who leaves or is removed loses access, but may still have what they saw or saved before then.',
        'The owner of Did She Eat can reach the stored information in order to run and repair the service. Entries are not end-to-end encrypted. We may also have to disclose information if the law requires it.',
      ],
    },
    {
      heading: 'Companies that handle it for us',
      paragraphs: ['These companies process information so that the service can run:'],
      bullets: [
        'Microsoft Azure hosts the service and its database, and stores the backups. The service is hosted in the United States.',
        'Cloudflare sits between your device and the service. Traffic passes through its network, which may include servers outside the United States.',
        'Resend delivers our email, such as confirmations, password resets and invitations. It receives the recipient’s address and the message.',
      ],
      closing: [
        'As with any website, the companies that deliver it receive technical information such as your IP address and the kind of browser or device you use, and may keep logs of it.',
      ],
    },
    {
      heading: 'How long it is kept, and how to delete it',
      paragraphs: [
        'We keep your information while your account exists. An entry you delete disappears from the app, but a record marked as deleted stays in the database so that other devices learn of the deletion. It is removed when the household is deleted.',
        'To delete your account, use “Delete account” in the app’s settings. This removes your account. When the last caregiver leaves a household by deleting their account, the household and all its entries are deleted too. If other caregivers remain, the household and its entries stay with them.',
        'Backups are kept for a limited time, so deleted information stays in them until they expire. Deleting your account does not erase copies already saved on other people’s devices.',
      ],
      closing: [`If you cannot do this yourself, write to ${CONTACT_EMAIL}.`],
    },
    {
      heading: 'Children',
      paragraphs: [
        'Did She Eat is for adults who are parents or caregivers. It is not directed at children, and children may not create accounts. It does hold records about a child, entered by that child’s caregiver.',
      ],
    },
    {
      heading: 'Not medical advice',
      paragraphs: [
        'Did She Eat is a record keeper. It is not medical advice and not a medical device. Ask a doctor or other qualified professional about a baby’s health.',
      ],
    },
    {
      heading: 'Changes to this policy',
      paragraphs: [
        'When this policy changes, the new version is posted on this page with a new effective date.',
      ],
    },
    {
      heading: 'Contact',
      paragraphs: [
        `Questions or requests about your information go to the owner at ${CONTACT_EMAIL}.`,
      ],
    },
  ],
};
