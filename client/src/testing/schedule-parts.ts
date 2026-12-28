import type { openScreen } from './open-screen';

type Opened = Pick<Awaited<ReturnType<typeof openScreen>>, 'field' | 'press' | 'text' | 'type'>;
type Part = keyof typeof PARTS;

/** The parts of the schedule's sentence with a number: how each is heard, and its field. */
const PARTS = {
  feedings: { heard: / has (.+) a day$/, label: 'Feedings per day', has_unit: false },
  bottle: {
    heard: /^with (.+) in each bottle$/,
    label: 'Amount in each bottle now',
    has_unit: true,
  },
  step: { heard: /^each bottle goes up by (.+)$/, label: 'Each bottle goes up by', has_unit: true },
  maximum: {
    heard: /^until (?:a bottle has (.+)|you stop it)$/,
    label: 'Maximum in one bottle (optional)',
    has_unit: true,
  },
};

/** Works the feeding schedule screen, where each number is changed in a sheet of its own. */
export function scheduleParts(
  opened: Opened & { buttonMatching: (heard: RegExp) => string },
  unit = 'ml',
) {
  const labelOf = (part: Part) =>
    PARTS[part].has_unit ? `${PARTS[part].label} in ${unit}` : PARTS[part].label;
  const openPart = (part: Part) => opened.press(opened.buttonMatching(PARTS[part].heard));
  return {
    openPart,
    labelOf,
    /** What a part of the sentence says, such as `90 ml`, or nothing for no maximum. */
    shown: (part: Part) => PARTS[part].heard.exec(opened.buttonMatching(PARTS[part].heard))?.[1],
    /** Types in a part's sheet and presses Done. */
    async change(part: Part, text: string) {
      await openPart(part);
      await opened.type(labelOf(part), text);
      await opened.press('Done');
    },
    /** Presses days in their sheet and then Done. */
    async pressDays(...days: string[]) {
      await opened.press(opened.buttonMatching(/^(?:On .+|Every day)$/));
      for (const day of days) await opened.press(day);
      await opened.press('Done');
    },
    async choosePause(label: 'Yes, going up' | 'No, paused') {
      await opened.press(opened.buttonMatching(/^Right now it is /));
      await opened.press(label);
      await opened.press('Done');
    },
    /** The words on the page with one space between them. */
    words: () => opened.text().replace(/\s+/g, ' ').replace(/ \./g, '.'),
  };
}
