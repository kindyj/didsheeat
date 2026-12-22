import { useState, type ReactNode } from 'react';

import { useServices } from '@/services';
import { Button, Page, Paragraph, Problem, ShownError, useSend } from '@/ui';
import { changedWords, nextChangeMs, type KeptEntry } from './use-entry-save';

interface EditEntryProps {
  title: string;
  /** As a caregiver calls it, such as `feeding`. */
  kind_name: string;
  entry: { id: string; updated_at_ms: number };
  deleteEntry: (id: string, updated_at_ms: number) => Promise<KeptEntry>;
  back_label?: string;
  /** Goes back, whether or not anything was changed. */
  onDone: () => void;
  /** The form. */
  children: ReactNode;
}

/** A saved entry's form, the way back and the way to delete it. */
export function EditEntry({
  title,
  back_label = 'Back to the day',
  onDone,
  children,
  ...deletion
}: EditEntryProps) {
  return (
    <Page title={title}>
      {children}
      <Button label={back_label} tone="plain" onPress={onDone} />
      <DeleteEntry {...deletion} onDeleted={onDone} />
    </Page>
  );
}

interface DeleteEntryProps extends Pick<EditEntryProps, 'kind_name' | 'entry' | 'deleteEntry'> {
  onDeleted: () => void;
}

function DeleteEntry({ kind_name, entry, deleteEntry, onDeleted }: DeleteEntryProps) {
  const { device } = useServices();
  const { is_sending, problem, send } = useSend();
  const [is_asking, setIsAsking] = useState(false);

  if (!is_asking) {
    return (
      <Button label={`Delete this ${kind_name}`} tone="plain" onPress={() => setIsAsking(true)} />
    );
  }
  const deleteForGood = () =>
    send(async () => {
      const kept = await deleteEntry(entry.id, nextChangeMs(device.nowMs(), entry));
      if (!kept.is_deleted) throw new ShownError(changedWords(kind_name));
      onDeleted();
    });
  return (
    <>
      <Paragraph>
        {`Delete this ${kind_name} for everybody in the household? There is no undo.`}
      </Paragraph>
      <Problem words={problem} />
      <Button
        label="Delete for good"
        tone="danger"
        is_disabled={is_sending}
        onPress={() => void deleteForGood()}
      />
      <Button label="Keep it" tone="plain" onPress={() => setIsAsking(false)} />
    </>
  );
}
