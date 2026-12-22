/**
 * The app's colours by what they are for. Dark is a nursery at night: little blue light, and the
 * colour of a lamp for what to press. Left is always the lamp and right always dusk.
 */
export const PALETTES = {
  dark: {
    ground: '#19141d',
    raised: '#282030',
    line: '#867790',
    text: '#f6ece2',
    quiet: '#bfb0c2',
    link: '#f4b975',
    lamp: '#f4b975',
    dusk: '#c3aef0',
    danger: '#ff9f92',
    /** Words on `lamp`, `dusk` and `danger`. */
    on_fill: '#19141d',
  },
  light: {
    ground: '#f6f2f8',
    raised: '#ffffff',
    line: '#827388',
    text: '#241b2a',
    quiet: '#62556a',
    link: '#824600',
    lamp: '#824600',
    dusk: '#5a3e9e',
    danger: '#a8261b',
    on_fill: '#ffffff',
  },
} as const;

export type ThemeName = keyof typeof PALETTES;
export type Palette = Record<keyof (typeof PALETTES)['dark'], string>;

export function readThemeName(text: string): ThemeName | undefined {
  return text === 'dark' || text === 'light' ? text : undefined;
}
