import { babyWriteSchema, emailSchema, newPasswordSchema } from '@didsheeat/shared';
import type { TextInputProps } from 'react-native';

/** Each kind of field: how the device should treat it, and what to say when it is not right. */
export const FIELD_KINDS = {
  email: {
    problem: 'Enter a whole email address, such as name@example.com.',
    read: (typed: string) => emailSchema.safeParse(typed).data,
    input: { autoComplete: 'email', inputMode: 'email', textContentType: 'username' },
  },
  password: {
    problem: 'Enter your password.',
    read: (typed: string) => typed || undefined,
    input: {
      autoComplete: 'current-password',
      secureTextEntry: true,
      textContentType: 'password',
    },
  },
  new_password: {
    problem: 'Choose a password of 10 to 200 characters.',
    read: (typed: string) => newPasswordSchema.safeParse(typed).data,
    input: {
      autoComplete: 'new-password',
      secureTextEntry: true,
      textContentType: 'newPassword',
    },
  },
  baby_name: {
    problem: 'Enter a name of up to 100 characters.',
    read: (typed: string) => babyWriteSchema.shape.name.safeParse(typed).data,
    input: { autoCapitalize: 'words' },
  },
  /** Left empty, it is read as an empty text. */
  date_of_birth: {
    problem: 'Write the date of birth as year-month-day, such as 2026-01-31, or leave it empty.',
    read: (typed: string) =>
      (typed.trim() && babyWriteSchema.shape.date_of_birth.safeParse(typed.trim()).data) ??
      undefined,
    input: { placeholder: 'YYYY-MM-DD', inputMode: 'text' },
  },
  /** Left empty, it is read as an empty text. */
  due_date: {
    problem: 'Write the due date as year-month-day, such as 2026-01-31, or leave it empty.',
    read: (typed: string) =>
      (typed.trim() && babyWriteSchema.shape.due_date.safeParse(typed.trim()).data) ?? undefined,
    input: { placeholder: 'YYYY-MM-DD', inputMode: 'text' },
  },
} satisfies Record<string, FieldKind>;

interface FieldKind {
  problem: string;
  /** The value to send, or nothing when what was typed cannot be sent. */
  read: (typed: string) => string | undefined;
  input: TextInputProps;
}

export interface Field<Name extends string = string> {
  name: Name;
  label: string;
  kind: keyof typeof FIELD_KINDS;
  /** What stands in the field at first. */
  first_text?: string;
}
