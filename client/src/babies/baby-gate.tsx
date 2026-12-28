import type { Baby } from '@didsheeat/shared';
import type { ReactNode } from 'react';

import { useChoice, useServices } from '@/services';
import { ChoiceRow, ChoiceTabs, Column, LoadProblem, Page, Paragraph, TextLink } from '@/ui';
import { BabyForm } from './baby-form';
import { useBabies } from './use-babies';

interface BabyGateProps {
  /** Given the baby being looked at, and the way to another when the household has several. */
  children: (baby: Baby, switcher: ReactNode) => ReactNode;
  /** Makes the way to another baby a low row of names, for a screen with little room. */
  has_low_switcher?: boolean;
}

/** Shows a screen about one baby, once the household has one. */
export function BabyGate({ children, has_low_switcher = false }: BabyGateProps) {
  const { chosen_baby_id } = useServices();
  const { loaded: babies, problem, reload } = useBabies();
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

  // The one chosen may not be among those read.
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

  const Choices = has_low_switcher ? ChoiceTabs : ChoiceRow;
  const switcher = babies.length > 1 && (
    <Choices
      label="Baby"
      choices={babies.map(({ id, name }) => ({ value: id, label: name }))}
      value={baby.id}
      onChoose={(id) => void chosen_baby_id.choose(id)}
    />
  );
  return children(baby, switcher);
}
