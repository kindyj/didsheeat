export const CONTACT_EMAIL = 'joshkindy@gmail.com';
export const EFFECTIVE_DATE = 'December 22, 2026';

/** What both pages say first: where the service can be used today. */
export const AVAILABILITY_NOTICE =
  'You can create an account on the website. The iPhone app is not available yet.';

export const OPERATOR =
  'Did She Eat is run by Joshua Kindy, an individual in Michigan, United States, not a company. “We” means him.';

export const MINIMUM_AGE =
  'You must be at least 13 to have an account. We do not ask your age. If we learn that a child under 13 has created an account, we will delete it. The baby does not have an account; you keep records about them.';

/** Said on both pages. It is true whether or not the server has the button switched on. */
export const WAYS_TO_SIGN_IN =
  'You sign in with your email address and a password. Where the website shows a Google button, you may be able to use your Google account instead. If your email address already has an account here, we may ask for its password.';

export const ACCOUNT_DELETION = `To delete your account, go to Settings and choose “Delete my account”. If you do not see that button, write to ${CONTACT_EMAIL} and ask us to delete it.`;

export const SERVICE_END =
  'If we end the service, we will email you at least 30 days before, so you can copy what you need, and then delete everything.';

/** What each page covers, said once on each. */
export const COVERAGE =
  'the Did She Eat website at didsheeat.com and, later, its iPhone app; “the app” below means either';

/** The words of a legal page. A section reads as its paragraphs, its list, then its closing. */
export interface LegalDocument {
  title: string;
  intro: readonly string[];
  sections: readonly LegalSection[];
}

export interface LegalSection {
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
  closing?: readonly string[];
}
