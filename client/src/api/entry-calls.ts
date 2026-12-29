import {
  babyListSchema,
  babyOrMarkerSchema,
  breastTimerListSchema,
  breastTimerSchema,
  diaperListSchema,
  diaperOrMarkerSchema,
  feedingListSchema,
  feedingOrMarkerSchema,
  feedingScheduleListSchema,
  feedingScheduleSchema,
  fortifiedRecipeSchema,
  pumpingListSchema,
  pumpingOrMarkerSchema,
  pumpingTimerListSchema,
  pumpingTimerSchema,
  stashSchema,
  weighInListSchema,
  weighInOrMarkerSchema,
  type Baby,
  type BabyOrMarker,
  type BabyWrite,
  type BreastTimer,
  type BreastTimerWrite,
  type Diaper,
  type DiaperOrMarker,
  type DiaperWrite,
  type Feeding,
  type FeedingOrMarker,
  type FeedingSchedule,
  type FeedingScheduleWrite,
  type FeedingWrite,
  type FortifiedRecipe,
  type FortifiedRecipeWrite,
  type Pumping,
  type PumpingOrMarker,
  type PumpingTimer,
  type PumpingTimerWrite,
  type PumpingWrite,
  type Stash,
  type WeighIn,
  type WeighInOrMarker,
  type WeighInWrite,
} from '@didsheeat/shared';

/** From the first instant up to, not including, the second. */
interface HouseholdRange {
  from_ms: number;
  until_ms: number;
}
interface BabyRange extends HouseholdRange {
  baby_id: string;
}

/**
 * What a household records. A list is the earliest first. A save takes an id made here, and sending
 * it again changes nothing more. A save or a deletion answers with what the server now holds, which
 * is another device's change when that is newer.
 */
export interface EntryCalls {
  getBabies(): Promise<Baby[]>;
  saveBaby(id: string, baby: BabyWrite): Promise<BabyOrMarker>;
  /** Erases everything recorded for the baby too. Only the household's owner may. */
  deleteBaby(id: string, updated_at_ms: number): Promise<BabyOrMarker>;

  getFeedings(range: BabyRange): Promise<Feeding[]>;
  saveFeeding(id: string, feeding: FeedingWrite): Promise<FeedingOrMarker>;
  deleteFeeding(id: string, updated_at_ms: number): Promise<FeedingOrMarker>;
  /** Those running in the household, on whichever device they were started. */
  getBreastTimers(): Promise<BreastTimer[]>;
  saveBreastTimer(id: string, timer: BreastTimerWrite): Promise<BreastTimer>;
  /** Answers with the feeding that takes the timer's place. */
  stopBreastTimer(id: string, stopped_at_ms: number): Promise<FeedingOrMarker>;
  /** Those of every baby in the household. */
  getFeedingSchedules(): Promise<FeedingSchedule[]>;
  saveFeedingSchedule(baby_id: string, schedule: FeedingScheduleWrite): Promise<FeedingSchedule>;
  /** The household's, or the default until it sets one. */
  getFortifiedRecipe(): Promise<FortifiedRecipe>;
  saveFortifiedRecipe(recipe: FortifiedRecipeWrite): Promise<FortifiedRecipe>;

  getDiapers(range: BabyRange): Promise<Diaper[]>;
  saveDiaper(id: string, diaper: DiaperWrite): Promise<DiaperOrMarker>;
  deleteDiaper(id: string, updated_at_ms: number): Promise<DiaperOrMarker>;

  /** The whole household's: a pumping is about no baby. */
  getPumpings(range: HouseholdRange): Promise<Pumping[]>;
  savePumping(id: string, pumping: PumpingWrite): Promise<PumpingOrMarker>;
  deletePumping(id: string, updated_at_ms: number): Promise<PumpingOrMarker>;
  getPumpingTimers(): Promise<PumpingTimer[]>;
  savePumpingTimer(id: string, timer: PumpingTimerWrite): Promise<PumpingTimer>;
  /**
   * Answers with the pumping that takes the timer's place, which has no amounts yet. Stop before
   * saving them: a stop replaces what was saved under the timer's id.
   */
  stopPumpingTimer(id: string, stopped_at_ms: number): Promise<PumpingOrMarker>;
  /** The household's frozen milk, as pumpings and bottles add up to now. */
  getStash(): Promise<Stash>;

  getWeighIns(range: BabyRange): Promise<WeighIn[]>;
  saveWeighIn(id: string, weigh_in: WeighInWrite): Promise<WeighInOrMarker>;
  deleteWeighIn(id: string, updated_at_ms: number): Promise<WeighInOrMarker>;
}

type Call = (method: string, path: string, body?: unknown) => Promise<Response>;

/** `call` sends a request in the caregiver's name. */
export function createEntryCalls(call: Call): EntryCalls {
  const get = async (path: string): Promise<unknown> => (await call('GET', path)).json();
  const put = async (path: string, body: unknown): Promise<unknown> =>
    (await call('PUT', path, body)).json();
  const remove = async (path: string, updated_at_ms: number): Promise<unknown> =>
    (await call('DELETE', `${path}?updated_at_ms=${updated_at_ms}`)).json();

  const inHousehold = ({ from_ms, until_ms }: HouseholdRange) =>
    `from_ms=${from_ms}&until_ms=${until_ms}`;
  const ofBaby = (range: BabyRange) => `baby_id=${range.baby_id}&${inHousehold(range)}`;

  return {
    getBabies: async () => babyListSchema.parse(await get('/babies')).babies,
    saveBaby: async (id, baby) => babyOrMarkerSchema.parse(await put(`/babies/${id}`, baby)),
    deleteBaby: async (id, updated_at_ms) =>
      babyOrMarkerSchema.parse(await remove(`/babies/${id}`, updated_at_ms)),

    getFeedings: async (range) =>
      feedingListSchema.parse(await get(`/feedings?${ofBaby(range)}`)).feedings,
    saveFeeding: async (id, feeding) =>
      feedingOrMarkerSchema.parse(await put(`/feedings/${id}`, feeding)),
    deleteFeeding: async (id, updated_at_ms) =>
      feedingOrMarkerSchema.parse(await remove(`/feedings/${id}`, updated_at_ms)),
    getBreastTimers: async () =>
      breastTimerListSchema.parse(await get('/breast-timers')).breast_timers,
    saveBreastTimer: async (id, timer) =>
      breastTimerSchema.parse(await put(`/breast-timers/${id}`, timer)),
    stopBreastTimer: async (id, stopped_at_ms) =>
      feedingOrMarkerSchema.parse(await put(`/breast-timers/${id}/stop`, { stopped_at_ms })),
    getFeedingSchedules: async () =>
      feedingScheduleListSchema.parse(await get('/feeding-schedules')).feeding_schedules,
    saveFeedingSchedule: async (baby_id, schedule) =>
      feedingScheduleSchema.parse(await put(`/feeding-schedules/${baby_id}`, schedule)),
    getFortifiedRecipe: async () => fortifiedRecipeSchema.parse(await get('/fortified-recipe')),
    saveFortifiedRecipe: async (recipe) =>
      fortifiedRecipeSchema.parse(await put('/fortified-recipe', recipe)),

    getDiapers: async (range) =>
      diaperListSchema.parse(await get(`/diapers?${ofBaby(range)}`)).diapers,
    saveDiaper: async (id, diaper) =>
      diaperOrMarkerSchema.parse(await put(`/diapers/${id}`, diaper)),
    deleteDiaper: async (id, updated_at_ms) =>
      diaperOrMarkerSchema.parse(await remove(`/diapers/${id}`, updated_at_ms)),

    getPumpings: async (range) =>
      pumpingListSchema.parse(await get(`/pumpings?${inHousehold(range)}`)).pumpings,
    savePumping: async (id, pumping) =>
      pumpingOrMarkerSchema.parse(await put(`/pumpings/${id}`, pumping)),
    deletePumping: async (id, updated_at_ms) =>
      pumpingOrMarkerSchema.parse(await remove(`/pumpings/${id}`, updated_at_ms)),
    getPumpingTimers: async () =>
      pumpingTimerListSchema.parse(await get('/pumping-timers')).pumping_timers,
    savePumpingTimer: async (id, timer) =>
      pumpingTimerSchema.parse(await put(`/pumping-timers/${id}`, timer)),
    stopPumpingTimer: async (id, stopped_at_ms) =>
      pumpingOrMarkerSchema.parse(await put(`/pumping-timers/${id}/stop`, { stopped_at_ms })),
    getStash: async () => stashSchema.parse(await get('/stash')),

    getWeighIns: async (range) =>
      weighInListSchema.parse(await get(`/weigh-ins?${ofBaby(range)}`)).weigh_ins,
    saveWeighIn: async (id, weigh_in) =>
      weighInOrMarkerSchema.parse(await put(`/weigh-ins/${id}`, weigh_in)),
    deleteWeighIn: async (id, updated_at_ms) =>
      weighInOrMarkerSchema.parse(await remove(`/weigh-ins/${id}`, updated_at_ms)),
  };
}
