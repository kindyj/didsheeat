import type { Baby } from '@didsheeat/shared';
import type { ReactNode } from 'react';

import { useChoice, useServices } from '@/services';
import { ChoiceRow, Column, LoadProblem, Page, Paragraph, TextLink, useLoaded } from '@/ui';
import { BabyForm } from './baby-form';

interface BabyGateProps {
  /** Given the baby being looked at, and the way to another when the household has several. */
  children: (baby: Baby, switcher: ReactNode) => ReactNode;
}

/** Shows a screen about one baby, once the household has one. */
export function BabyGate({ children }: BabyGateProps) {
  const { api, chosen_baby_id } = useServices();
  const { loaded: babies, problem, reload } = useLoaded(api.getBabies);
  const chosen_id = useChoice(chosen_baby_id);

  if (!babies) {
    return (
      <Column>
        {problem ? (
          <LoadProblem words={problem} onRetry={() => void reload()} />
        ) : (
          <Paragraph>Loading…</Paragraph>
        )}
        <TextLink href="/settings">Settings</TextLink>
      </Column>
    );
  }

  // The one chosen may belong to a household this caregiver has left.
  const baby = babies.find(({ id }) => id === chosen_id) ?? babies[0];
  if (!baby) {
    return (
      <Page title="Who are you feeding?">
        <Paragraph>
          Add your baby to start. If somebody has invited you to their household, open the link in
          their invitation instead.
        </Paragraph>
        <BabyForm onSaved={reload} />
        <TextLink href="/settings">Settings</TextLink>
      </Page>
    );
  }

  const switcher = babies.length > 1 && (
    <ChoiceRow
      label="Baby"
      choices={babies.map(({ id, name }) => ({ value: id, label: name }))}
      value={baby.id}
      onChoose={(id) => void chosen_baby_id.choose(id)}
    />
  );
  return children(baby, switcher);
}
