export const CONTACT_EMAIL = 'joshkindy@gmail.com';
export const EFFECTIVE_DATE = '2026-12-22';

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
