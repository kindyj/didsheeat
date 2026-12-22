/** The three things a diaper can be, as a caregiver chooses between them. */
export const DIAPER_KINDS = [
  { value: 'wet', label: 'Wet', contents: { is_wet: true, is_dirty: false } },
  { value: 'dirty', label: 'Dirty', contents: { is_wet: false, is_dirty: true } },
  { value: 'both', label: 'Both', contents: { is_wet: true, is_dirty: true } },
] as const;
