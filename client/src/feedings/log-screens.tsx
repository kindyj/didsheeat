import { useRouter } from 'expo-router';

import { BabyGate } from '@/babies';
import { Page } from '@/ui';
import { BottleForm } from './bottle-form';
import { BreastForm } from './breast-form';

export function LogBottleScreen() {
  const router = useRouter();
  return (
    <BabyGate>
      {({ id, name }, switcher) => (
        <Page title={`A bottle for ${name}`} has_home_link>
          {switcher}
          <BottleForm baby_id={id} onSaved={() => router.dismissTo('/')} />
        </Page>
      )}
    </BabyGate>
  );
}

export function LogBreastFeedingScreen() {
  const router = useRouter();
  return (
    <BabyGate>
      {({ id, name }, switcher) => (
        <Page title={`A breast feeding for ${name}`} has_home_link>
          {switcher}
          <BreastForm baby_id={id} onSaved={() => router.dismissTo('/')} />
        </Page>
      )}
    </BabyGate>
  );
}
