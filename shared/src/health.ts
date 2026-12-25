import { z } from 'zod';

/** What `GET /api/health` answers when the server and its database are working. */
export const healthReplySchema = z.object({
  status: z.literal('ok'),
  checked_at: z.iso.datetime(),
  /** Whether a backup of the database succeeded within two days. False too when that is not known. */
  is_backup_recent: z.boolean(),
});

export type HealthReply = z.infer<typeof healthReplySchema>;
