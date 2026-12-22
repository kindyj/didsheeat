import type { Mail, MailMessage } from './mail.ts';

/** Mail for tests: keeps what was sent. */
export function memoryMail(): Mail & { sent: MailMessage[] } {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}
