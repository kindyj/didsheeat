import type { Clock } from './clock.ts';
import { fileMail } from './file-mail.ts';
import type { Mail } from './mail.ts';
import { resendMail } from './resend-mail.ts';
import type { SendRequest } from './send-request.ts';

interface MailOptions {
  resend_api_key: string | undefined;
  mail_from: string;
  /** Where messages are written while there is no key. */
  mail_folder: string;
  clock: Clock;
  sendRequest?: SendRequest;
}

/** Resend when there is a key for it, otherwise files. `description` says which, for the log. */
export function chooseMail({
  resend_api_key,
  mail_from,
  mail_folder,
  clock,
  sendRequest,
}: MailOptions): { mail: Mail; description: string } {
  if (resend_api_key === undefined) {
    return {
      mail: fileMail(mail_folder, clock),
      description:
        'No mail provider is configured. Messages are written to outbox-mail/ in DATA_DIR.',
    };
  }
  return {
    mail: resendMail({ api_key: resend_api_key, from: mail_from, sendRequest }),
    description: `Mail is sent through Resend, from ${mail_from}.`,
  };
}
