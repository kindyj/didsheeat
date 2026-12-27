import type { Baby } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';

import { BabyGate } from '@/babies';
import { Page } from '@/ui';
import { BottleForm } from './bottle-form';
import { BreastForm } from './breast-form';
import { useFirstAmount } from './use-first-amount';

export function LogBottleScreen() {
  return <BabyGate>{(baby, switcher) => <LogBottle baby={baby} switcher={switcher} />}</BabyGate>;
}

function LogBottle({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const router = useRouter();
  const first_volume_ml = useFirstAmount(baby.id);
  return (
    <Page title={`A bottle for ${baby.name}`} has_home_link>
      {switcher}
      <BottleForm
        baby_id={baby.id}
        first_volume_ml={first_volume_ml}
        onSaved={() => router.dismissTo('/')}
      />
    </Page>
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
