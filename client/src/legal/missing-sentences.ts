import type { LegalDocument } from './document.ts';

/** The words that stand before the first section of each page, under no heading. */
export const INTRO = 'Before the first section';

/** The sentences that a page no longer says where they belong. */
export function missingSentences(
  page: LegalDocument,
  wanted: Record<string, readonly string[]>,
): string[] {
  return Object.entries(wanted).flatMap(([heading, sentences]) => {
    const section = page.sections.find((candidate) => candidate.heading === heading);
    const words =
      heading === INTRO
        ? page.intro
        : [
            ...(section?.paragraphs ?? []),
            ...(section?.bullets ?? []),
            ...(section?.closing ?? []),
          ];
    const said = words.join('\n');
    return sentences.filter((sentence) => !said.includes(sentence));
  });
}
