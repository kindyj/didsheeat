export const CONTACT_EMAIL = 'joshkindy@gmail.com';
export const EFFECTIVE_DATE = 'December 22, 2026';

/** What both pages say first, for as long as nobody can sign up. */
export const BUILDING_NOTICE =
  'Did She Eat is still being built. You cannot create an account yet. This page describes how the service will work when you can, and it will be updated before then.';

export const OPERATOR = 'Did She Eat is run by one person, not a company. “We” means that person.';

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
