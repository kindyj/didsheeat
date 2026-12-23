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

export const TERMS_OF_USE: LegalDocument = {
  title: 'Terms of use',
  intro: [
    AVAILABILITY_NOTICE,
    OPERATOR,
    `These terms cover your use of ${COVERAGE}. By creating an account or using the service you agree to them. If you do not agree, do not use it.`,
  ],
  sections: [
    {
      heading: 'The service',
      paragraphs: [
        'Did She Eat is a free tracker for a baby’s feedings, pumping, diapers and weigh-ins. It may change or be shut down.',
        'It can have faults or be unavailable, and we cannot promise records will never be lost. If something matters, such as a weight from the clinic, keep a copy somewhere else too.',
      ],
    },
    {
      heading: 'Who may use it',
      paragraphs: [
        'Did She Eat is for parents and other caregivers. Only record a baby you care for, and only invite people who should see that baby’s records.',
        MINIMUM_AGE,
        WAYS_TO_SIGN_IN,
        'Keep your password private. If you sign in with Google, keep your Google account secure too. Tell us if you think someone else is using your Did She Eat account. You are responsible for what you do with that account, and for what others do if you share your password.',
      ],
    },
    {
      heading: 'Acceptable use',
      paragraphs: ['Do not:'],
      bullets: [
        'break the law or harm anyone with the service;',
        'reach, or try to reach, an account or household that is not yours;',
        'try to break, overload or find ways into the service;',
        'send invitations or other email to people who would not want them;',
        'put anything in it that is unlawful or that you have no right to share.',
      ],
      closing: [`If you find a security problem, please tell us privately at ${CONTACT_EMAIL}.`],
    },
    {
      heading: 'Not medical advice',
      paragraphs: [
        'Did She Eat keeps a record. It does not give medical advice, and it cannot tell you whether your baby is getting enough or is well. Entries, totals and timers can be wrong or missing. If something worries you, trust that and call your baby’s doctor, nurse or midwife, even if the numbers look fine. In an emergency, call your local emergency number.',
        'Do not use it as the only basis for a medical decision. It is not intended to diagnose, treat, cure or prevent any condition.',
      ],
    },
    {
      heading: 'Your entries and privacy',
      paragraphs: [
        'We do not claim ownership of what you record. Entries belong to the household: every caregiver in it can see them. If others remain in the household when you leave, are removed or delete your account, the entries stay with them and you lose access. If you are its only caregiver, the entries are deleted when you delete your account, and when you accept an invitation to join another household; the app asks you to confirm first.',
        'You allow us to store what you record, copy it and show it to your household as needed to run the service. The privacy policy at didsheeat.com/privacy says how information is handled.',
      ],
    },
    {
      heading: 'Ending your use',
      paragraphs: [
        `You can stop at any time. ${ACCOUNT_DELETION}`,
        'Each household has one owner: at first, the person who started it. Only the owner can invite people or remove them. The owner can make another caregiver in the household the owner, and must do so before leaving, joining another household or deleting their account while other people are in it. We may suspend or close an account that breaks these terms or puts the service or other people at risk, and we may end the service.',
        SERVICE_END,
      ],
    },
    {
      heading: 'The source code',
      paragraphs: [
        'The source code of Did She Eat is published at github.com/kindyj/didsheeat under the GNU Affero General Public License, version 3 (AGPL-3.0). That licence covers the code. These terms cover the service we run, and take away none of the rights the licence gives you to the code.',
      ],
    },
    {
      heading: 'No warranty',
      paragraphs: [
        'We work to keep it running and correct, but we cannot promise it always will be.',
        'The service is provided free, “as is” and “as available”, without warranties of any kind, express or implied, including fitness for a particular purpose, accuracy and non-infringement.',
      ],
    },
    {
      heading: 'Limit of liability',
      paragraphs: [
        'Did She Eat is free and run by one person. So, to the fullest extent the law allows, our total liability to you for anything to do with the service is limited to the amount you paid us to use it. The service is free, so that amount is zero.',
        'None of this limits liability for gross negligence, wilful misconduct or fraud, for death or personal injury caused by negligence where the law forbids limiting it, or any other liability or right the law does not let us limit. It does not limit any claim that belongs to a child.',
      ],
    },
    {
      heading: 'Governing law',
      paragraphs: [
        'The law of the State of Michigan, United States, governs these terms. If the law where you live gives you consumer rights that cannot be waived, you keep them.',
      ],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: [
        'If these terms change, the new version is posted on this page with a new date. If you do not agree, you can delete your account. If you keep using the service after the change takes effect, the new terms apply.',
      ],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions about these terms go to ${CONTACT_EMAIL}.`],
    },
  ],
};
