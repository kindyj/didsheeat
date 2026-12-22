import { useLocalSearchParams, useRouter } from 'expo-router';

import { useServices } from '@/services';
import { LoadProblem, Page, Paragraph, TextLink, useLoaded } from '@/ui';
import { BabyForm } from './baby-form';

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
  const { api } = useServices();
  const router = useRouter();
  const { loaded: babies, problem, reload } = useLoaded(api.getBabies);
  const baby = babies?.find((known) => known.id === id);
  return (
    <Page title={baby?.name ?? 'Baby'} has_home_link>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {babies && !baby && <Paragraph>That baby is not in your household.</Paragraph>}
      {baby && <BabyForm key={baby.id} baby={baby} onSaved={() => router.dismissTo('/settings')} />}
      <TextLink href="/settings">Settings</TextLink>
    </Page>
  );
}
