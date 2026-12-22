export const CONTACT_EMAIL = 'joshkindy@gmail.com';
export const EFFECTIVE_DATE = 'December 22, 2026';

/** What both pages say first, for as long as nobody can sign up. */
export const BUILDING_NOTICE =
  'Did She Eat is still being built. You cannot create an account yet. This page describes how the service will work when you can, and it will be updated before then.';

export const OPERATOR =
  'Did She Eat is run by Joshua Kindy, an individual in Michigan, United States, not a company. “We” means him.';

export const MINIMUM_AGE =
  'You must be at least 13 to have an account. We do not ask your age. If we learn that a child under 13 has created an account, we will delete it. The baby does not have an account; you keep records about them.';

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
