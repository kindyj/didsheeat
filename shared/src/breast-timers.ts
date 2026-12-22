import { z } from 'zod';

import { deviceMadeIdSchema, instantMsSchema, utcOffsetMinsSchema } from './entries.ts';

/** `PUT /api/breast-timers/:id`, which starts a timer, or switches its side when sent again. */
export const breastTimerWriteSchema = z.object({
  baby_id: deviceMadeIdSchema,
  side: z.enum(['left', 'right']),
  started_at_ms: instantMsSchema,
  utc_offset_mins: utcOffsetMinsSchema,
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

export const breastTimerSchema = breastTimerWriteSchema.extend({
  /** Also the id of the feeding that stopping the timer writes. */
  id: deviceMadeIdSchema,
  has_switched_side: z.boolean(),
});

/** `GET /api/breast-timers`: every timer running in the household, the first started first. */
export const breastTimerListSchema = z.object({ breast_timers: z.array(breastTimerSchema) });

/** `PUT /api/breast-timers/:id/stop`, which answers with the feeding. */
export const breastTimerStopSchema = z.object({ stopped_at_ms: instantMsSchema });

export type BreastTimerWrite = z.infer<typeof breastTimerWriteSchema>;
export type BreastTimer = z.infer<typeof breastTimerSchema>;
export type BreastTimerList = z.infer<typeof breastTimerListSchema>;
