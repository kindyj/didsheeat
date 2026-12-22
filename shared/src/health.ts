import { z } from 'zod';

/** What `GET /api/health` answers when the server and its database are working. */
export const healthReplySchema = z.object({
  status: z.literal('ok'),
  checked_at: z.iso.datetime(),
});

export type HealthReply = z.infer<typeof healthReplySchema>;
