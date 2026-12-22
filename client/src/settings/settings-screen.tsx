import { DeleteAccount, SignOutButton } from '@/auth';
import { BabyList } from '@/babies';
import { HouseholdSection } from '@/households';
import { LegalLinks } from '@/legal';
import { useChoice, useServices } from '@/services';
import { ChoiceRow, Heading, Page, ThemeChoice } from '@/ui';

export function SettingsScreen() {
  const { display_units } = useServices();
  return (
    <Page title="Settings" has_home_link>
      <ThemeChoice />
      <ChoiceRow
        label="Amounts and weights"
        choices={[
          { value: 'us', label: 'Ounces and pounds' },
          { value: 'metric', label: 'Millilitres and kilograms' },
        ]}
        value={useChoice(display_units)}
        onChoose={(units) => void display_units.choose(units)}
      />
      <BabyList />
      <HouseholdSection />
      <Heading>Account</Heading>
      <SignOutButton />
      <DeleteAccount />
      <LegalLinks />
    </Page>
  );
}
