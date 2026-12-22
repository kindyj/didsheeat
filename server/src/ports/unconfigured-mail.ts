import type { Mail } from './mail.ts';

/** Refuses to send, so a message is never lost silently on a server with no mail provider. */
export const unconfiguredMail: Mail = {
  async send() {
    throw new Error('No mail provider is configured.');
  },
};
