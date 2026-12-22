import { TextField } from '@/ui';

const LONGEST_NOTE = 1000;

export function NoteField({ note, onChange }: { note: string; onChange: (note: string) => void }) {
  return (
    <TextField
      label="Note (optional)"
      value={note}
      maxLength={LONGEST_NOTE}
      onChangeText={onChange}
    />
  );
}

/** A note is one line or none. */
export function readNote(typed: string): string | null {
  return typed.trim() || null;
}
