import { View } from 'react-native';

import { useBabies } from '@/babies';
import { useHousehold } from '@/households';
import { LegalLinks } from '@/legal';
import { useChoice, useServices } from '@/services';
import { LoadProblem, Page } from '@/ui';
import { useWeighInUnits } from '@/weigh-ins';
import { MenuLink } from './menu-link';
import { babiesWords, deviceWords, householdWords, signedInEmail } from './menu-words';

/** The settings by whom they affect: four lines, each with what is set now. */
export function SettingsScreen() {
  const { theme_name, display_units } = useServices();
  const now_on_device = deviceWords({
    theme_name: useChoice(theme_name),
    volume_units: useChoice(display_units),
    weigh_in_units: useWeighInUnits(),
  });
  const babies = useBabies();
  const household = useHousehold();

  // Usually the same for both, so it is said once.
  const problem = babies.problem ?? household.problem;
  const readAgain = () => {
    void babies.reload();
    void household.reload();
  };
  const loadingWords = (own_problem: string | undefined) => (own_problem ? undefined : 'Loading…');
  const is_alone = household.loaded?.caregivers.length === 1;

  return (
    <Page title="Settings" has_home_link>
      {problem && <LoadProblem words={problem} onRetry={readAgain} />}
      <View>
        <MenuLink
          href="/this-device"
          label="This device"
          now={now_on_device}
          affects="Changes only what you see here"
        />
        <MenuLink
          href="/babies"
          label="Babies"
          now={babies.loaded ? babiesWords(babies.loaded) : loadingWords(babies.problem)}
          affects="Everybody in the household sees a change"
        />
        <MenuLink
          href="/household"
          label="Household"
          now={
            household.loaded ? householdWords(household.loaded) : loadingWords(household.problem)
          }
          affects="Changes who sees and adds entries"
        />
        <MenuLink
          href="/account"
          label="Account"
          now={household.loaded ? signedInEmail(household.loaded) : loadingWords(household.problem)}
          affects={`Affects only you: sign out, ${is_alone ? '' : 'leave, '}delete`}
        />
      </View>
      <LegalLinks />
    </Page>
  );
}
