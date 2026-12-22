import { CONTACT_EMAIL, type LegalDocument } from './document.ts';

export const TERMS_OF_USE: LegalDocument = {
  title: 'Terms of use',
  intro: [
    'These terms cover your use of Did She Eat, on didsheeat.com and as an iPhone app. “We” means the owner of Did She Eat, who runs it. By creating an account or using the service you agree to them. If you do not agree, do not use it.',
  ],
  sections: [
    {
      heading: 'The service',
      paragraphs: [
        'Did She Eat is a free tracker for a baby’s feedings, pumping, diapers and weigh-ins. It may change, have faults, be unavailable or be shut down. Keep your own record of anything you cannot afford to lose.',
      ],
    },
    {
      heading: 'Who may use it',
      paragraphs: [
        'You must be an adult who is a parent or caregiver. Record information about a baby only if you are entitled to, and invite into your household only people who are entitled to see it. You are responsible for your password and for what is done with your account.',
      ],
    },
    {
      heading: 'Acceptable use',
      paragraphs: ['Do not:'],
      bullets: [
        'break the law or harm anyone with the service;',
        'reach, or try to reach, an account or household that is not yours;',
        'disrupt, overload or probe the service, or get around its limits;',
        'send invitations or other email to people who would not want them;',
        'put anything in it that is unlawful or that you have no right to share.',
      ],
    },
    {
      heading: 'Not medical advice',
      paragraphs: [
        'Did She Eat is not medical advice and not a medical device. It does not tell you whether a baby is eating, growing or healthy enough. Entries, totals and timers can be wrong, late or missing, so do not rely on it for decisions about care. Ask a doctor or other qualified professional, and in an emergency call your local emergency number.',
      ],
    },
    {
      heading: 'Your entries and privacy',
      paragraphs: [
        'What you record remains yours. You allow us to store it, copy it and show it to your household as needed to run the service. The privacy policy at didsheeat.com/privacy says how information is handled.',
      ],
    },
    {
      heading: 'Ending your use',
      paragraphs: [
        'You can stop at any time and delete your account in the app’s settings. A household’s longest-standing caregiver can remove other caregivers from it. We may suspend or close an account that breaks these terms or puts the service or other people at risk, and we may end the service.',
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
        'The service is provided free, “as is” and “as available”, without warranties of any kind, express or implied, including fitness for a particular purpose, accuracy and non-infringement.',
      ],
    },
    {
      heading: 'Limit of liability',
      paragraphs: [
        'To the fullest extent the law allows, we are not liable for any indirect, incidental, special or consequential loss, or for lost or incorrect records. Our total liability for anything to do with the service is limited to the amount you paid us to use it, which for this free service is nothing. Some places do not allow these limits, and nothing here limits liability or rights that the law does not let us limit.',
      ],
    },
    {
      heading: 'Governing law',
      paragraphs: ['The law of the State of Michigan, United States, governs these terms.'],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: [
        'When these terms change, the new version is posted on this page with a new effective date. Using the service after that date means you accept the new terms.',
      ],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions about these terms go to ${CONTACT_EMAIL}.`],
    },
  ],
};
