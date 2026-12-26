import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment } from 'react';

import { useServices } from '@/services';
import { LoadProblem, Page, Paragraph, TextLink } from '@/ui';
import { BabyForm } from './baby-form';
import { DeleteBaby } from './delete-baby';
import { useBabies } from './use-babies';

/** Adds a baby, or changes the one whose id is in the address. */
export function BabyScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { chosen_baby_id } = useServices();
  const router = useRouter();
  if (id) return <ChangeBaby id={id} />;
  return (
    <Page title="Add a baby" has_home_link>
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
  const goBack = () => router.dismissTo('/settings');
  return (
    <Page title={baby?.name ?? 'Baby'} has_home_link>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {babies && !baby && <Paragraph>That baby is not in your household.</Paragraph>}
      {baby && (
        <Fragment key={baby.id}>
          <BabyForm baby={baby} onSaved={goBack} />
          <DeleteBaby baby={baby} onDeleted={goBack} />
        </Fragment>
      )}
      <TextLink href="/settings">Settings</TextLink>
    </Page>
  );
}
