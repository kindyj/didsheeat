import { useChoice, useServices } from '@/services';
import { PALETTES, type Palette } from './palettes';

/** The colours to draw with, in the theme the caregiver chose. */
export function useTheme(): Palette {
  return PALETTES[useChoice(useServices().theme_name)];
}
