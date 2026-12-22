import { useRouter } from 'expo-router';

import { Page } from '@/ui';
import { PumpingForm } from './pumping-form';

/** Asks for no baby: a pumping belongs to the household. */
export function LogPumpingScreen() {
  const router = useRouter();
  return (
    <Page title="A finished pumping" has_home_link>
      <PumpingForm onSaved={() => router.dismissTo('/')} />
    </Page>
  );
}
