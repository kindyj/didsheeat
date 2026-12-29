import { useCallback, useEffect } from 'react';

import { useServices } from '@/services';
import { useLoaded } from '@/ui';

/**
 * The household's babies, read as `useLoaded` reads. What they show of a change of household or of a
 * deleted baby is passed on, and a baby switched to that is not among them is forgotten.
 */
export function useBabies() {
  const { api, chosen_baby_id, shown_household } = useServices();
  const read = useCallback(() => shown_household.readBabies(api.getBabies), [api, shown_household]);
  const loading = useLoaded(read);
  const babies = loading.loaded;

  useEffect(() => {
    if (!babies) return;
    const baby_ids = babies.map(({ id }) => id);
    shown_household.seeBabies(baby_ids);
    const chosen_id = chosen_baby_id.get();
    if (chosen_id && !baby_ids.includes(chosen_id)) void chosen_baby_id.forget();
  }, [babies, chosen_baby_id, shown_household]);

  return loading;
}
