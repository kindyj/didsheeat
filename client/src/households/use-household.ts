import { useEffect } from 'react';

import { useServices } from '@/services';
import { useLoaded } from '@/ui';

/** The caregiver's household, read as `useLoaded` reads. A change of household is passed on. */
export function useHousehold() {
  const { api, shown_household } = useServices();
  const loading = useLoaded(api.getHousehold);
  const household = loading.loaded;
  const household_id = household?.id;

  useEffect(() => {
    if (household_id !== undefined) shown_household.seeHousehold(household_id);
  }, [household_id, shown_household]);

  const is_owner =
    household !== undefined && household.owner_caregiver_id === household.signed_in_caregiver_id;
  return { ...loading, is_owner };
}
