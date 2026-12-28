export type ShownHousehold = ReturnType<typeof createShownHousehold>;

interface ForgetOptions {
  /** Removes what the device stored about the household. */
  forgetKept: () => void;
  /** Removes what the device stored about one baby. */
  forgetBaby: (baby_id: string) => void;
}

/**
 * Which household's rows this device has been showing. When that turns out to be another one,
 * whoever listens drops what it read of the old one, and so it does when a baby is deleted or its
 * caregivers are changed here.
 */
export function createShownHousehold({ forgetKept, forgetBaby }: ForgetOptions) {
  let generation = 0;
  let seen_household_id: string | undefined;
  let seen_baby_ids: string[] = [];
  const listeners = new Set<() => void>();

  function dropWhatWasRead() {
    generation += 1;
    for (const listener of listeners) listener();
  }

  function hasChanged() {
    seen_household_id = undefined;
    seen_baby_ids = [];
    forgetKept();
    dropWhatWasRead();
  }

  function babyIsDeleted(baby_id: string) {
    seen_baby_ids = seen_baby_ids.filter((id) => id !== baby_id);
    forgetBaby(baby_id);
    dropWhatWasRead();
  }

  return {
    /** Goes up each time what was read before must no longer be shown. */
    getGeneration: () => generation,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hasChanged,
    /** Told when this device removed somebody or handed over the role. */
    caregiversHaveChanged: dropWhatWasRead,
    /** Told of a baby this device deleted. */
    babyIsDeleted,
    seeHousehold(household_id: string) {
      if (seen_household_id !== undefined && seen_household_id !== household_id) hasChanged();
      seen_household_id = household_id;
    },
    /**
     * A baby that has gone was deleted by another caregiver if one seen beside it is still there. If
     * none is, this may be another household.
     */
    seeBabies(baby_ids: string[]) {
      const gone_ids = seen_baby_ids.filter((id) => !baby_ids.includes(id));
      if (gone_ids.length > 0 && gone_ids.length === seen_baby_ids.length) hasChanged();
      else for (const id of gone_ids) babyIsDeleted(id);
      seen_baby_ids = baby_ids;
    },
  };
}
