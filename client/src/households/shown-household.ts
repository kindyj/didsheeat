export type ShownHousehold = ReturnType<typeof createShownHousehold>;

/**
 * Which household's rows this device has been showing. When that turns out to be another one,
 * whoever listens drops what it read of the old one. `forgetKept` removes what the device stored
 * about it.
 */
export function createShownHousehold(forgetKept: () => void) {
  let generation = 0;
  let seen_household_id: string | undefined;
  let seen_baby_ids: string[] = [];
  const listeners = new Set<() => void>();

  function hasChanged() {
    generation += 1;
    seen_household_id = undefined;
    seen_baby_ids = [];
    forgetKept();
    for (const listener of listeners) listener();
  }

  return {
    /** Goes up each time the household changes. What was read before then is of the old one. */
    getGeneration: () => generation,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hasChanged,
    seeHousehold(household_id: string) {
      if (seen_household_id !== undefined && seen_household_id !== household_id) hasChanged();
      seen_household_id = household_id;
    },
    /** A baby is never deleted by itself, so one that has gone means another household. */
    seeBabies(baby_ids: string[]) {
      if (seen_baby_ids.some((id) => !baby_ids.includes(id))) hasChanged();
      seen_baby_ids = baby_ids;
    },
  };
}
