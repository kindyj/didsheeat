import { z } from 'zod';

import { deviceMadeIdSchema, instantMsSchema, utcOffsetMinsSchema } from './entries.ts';

/** `PUT /api/pumping-timers/:id`, which starts a timer, or corrects its start when sent again. */
export const pumpingTimerWriteSchema = z.object({
  started_at_ms: instantMsSchema,
  utc_offset_mins: utcOffsetMinsSchema,
  /** When the caregiver made this change, by their device. The newest change is the one kept. */
  updated_at_ms: instantMsSchema,
});

export const pumpingTimerSchema = pumpingTimerWriteSchema.extend({
  /** Also the id of the pumping that stopping the timer writes. */
  id: deviceMadeIdSchema,
});

/** `GET /api/pumping-timers`: every timer running in the household, the first started first. */
export const pumpingTimerListSchema = z.object({ pumping_timers: z.array(pumpingTimerSchema) });

/** `PUT /api/pumping-timers/:id/stop`, which answers with the pumping. */
export const pumpingTimerStopSchema = z.object({ stopped_at_ms: instantMsSchema });

export type PumpingTimerWrite = z.infer<typeof pumpingTimerWriteSchema>;
export type PumpingTimer = z.infer<typeof pumpingTimerSchema>;
export type PumpingTimerList = z.infer<typeof pumpingTimerListSchema>;
