import { emailSchema, newPasswordSchema } from '@didsheeat/shared';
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
}
