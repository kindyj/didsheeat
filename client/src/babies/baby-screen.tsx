import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment } from 'react';

import { useServices } from '@/services';
import { LoadProblem, Page, Paragraph } from '@/ui';
import { BabyForm } from './baby-form';
import { DeleteBaby } from './delete-baby';
import { useBabies } from './use-babies';

const TO_BABIES = { href: '/babies', label: 'Babies' } as const;

/** Adds a baby, or changes the one whose id is in the address. */
export function BabyScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { chosen_baby_id } = useServices();
  const router = useRouter();
  if (id) return <ChangeBaby id={id} />;
  return (
    <Page title="Add a baby" back_link={TO_BABIES}>
      <BabyForm
        onSaved={async (baby) => {
          await chosen_baby_id.choose(baby.id);
          router.dismissTo('/');
        }}
      />
    </Page>
  );
}

function ChangeBaby({ id }: { id: string }) {
  const router = useRouter();
  const { loaded: babies, problem, reload } = useBabies();
  const baby = babies?.find((known) => known.id === id);
  const goBack = () => router.dismissTo(TO_BABIES.href);
  return (
    <Page title={baby?.name ?? 'Baby'} back_link={TO_BABIES}>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {babies && !baby && <Paragraph>That baby is not in your household.</Paragraph>}
      {baby && (
        <Fragment key={baby.id}>
          <BabyForm baby={baby} onSaved={goBack} />
          <DeleteBaby baby={baby} onDeleted={goBack} />
        </Fragment>
      )}
    </Page>
  );
}
