import {
  DEFAULT_FORTIFIED_RECIPE,
  type Baby,
  type BreastTimer,
  type Diaper,
  type Feeding,
  type FeedingSchedule,
  type FortifiedRecipe,
  type Household,
  type Pumping,
  type PumpingTimer,
  type Stash,
  type WeighIn,
} from '@didsheeat/shared';

import { BABY, breastFeeding, pumping } from './entries';
import { noContent, refusal, type RecordedRequest } from './recorded-server';

interface Kept {
  household: Household;
  babies: Baby[];
  feedings: Feeding[];
  breast_timers: BreastTimer[];
  feeding_schedules: FeedingSchedule[];
  diapers: Diaper[];
  pumpings: Pumping[];
  pumping_timers: PumpingTimer[];
  weigh_ins: WeighIn[];
  /** Answered as it stands here: nothing recorded changes it. */
  stash: Stash;
  fortified_recipe: FortifiedRecipe;
}

export const CAREGIVER_ID = '7d3f0c52-6a0e-4a53-9a55-0f6a4a0f7b11';

/** Its one caregiver is signed in and owns it. */
export const HOUSEHOLD: Household = {
  id: '0b9d4f0e-55c1-4c36-8f5e-6a1d5d0a2c22',
  display_units: 'us',
  caregivers: [{ id: CAREGIVER_ID, email: 'ada@example.test', joined_at_ms: 1 }],
  owner_caregiver_id: CAREGIVER_ID,
  signed_in_caregiver_id: CAREGIVER_ID,
};

const EMPTY: Kept = {
  household: HOUSEHOLD,
  babies: [BABY],
  feedings: [],
  breast_timers: [],
  feeding_schedules: [],
  diapers: [],
  pumpings: [],
  pumping_timers: [],
  weigh_ins: [],
  stash: { volume_ml: 0, used_volume_ml: 0, has_enough_history: false },
  fortified_recipe: DEFAULT_FORTIFIED_RECIPE,
};

/**
 * Stands in for `fetch` where a screen reads again what it wrote: it keeps a household's rows and
 * answers as the server does, without its checks.
 */
export function smallServer(first_kept: Partial<Kept> = {}) {
  const requests: RecordedRequest[] = [];
  let held: Promise<void> = Promise.resolve();
  const server = {
    requests,
    kept: { ...structuredClone(EMPTY), ...first_kept },
    /** While set, every request fails with it: an error for no answer, or a response. */
    failure: undefined as (() => Response | Error) | undefined,
    /** Keeps every answer back until the function it returns is called. */
    hold() {
      let release = () => {};
      held = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
    send: (async (url, init) => {
      const request: RecordedRequest = {
        method: init?.method ?? 'GET',
        url: String(url),
        token: new Headers(init?.headers).get('authorization'),
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      };
      requests.push(request);
      await held;
      const reply = server.failure?.() ?? answer(server.kept, request);
      if (reply instanceof Error) throw reply;
      return reply;
    }) as typeof fetch,
    /** Deletes a baby as another caregiver's device would. */
    deleteBaby: (id: string) => deleteBaby(server.kept, id),
    /** The changes sent, without the reads. */
    writes: () => requests.filter(({ method }) => method !== 'GET'),
  };
  return server;
}

/** The baby and everything recorded for it. */
function deleteBaby(kept: Kept, id: string): void {
  const isAboutAnother = ({ baby_id }: { baby_id: string }) => baby_id !== id;
  kept.babies = kept.babies.filter((baby) => baby.id !== id);
  kept.feedings = kept.feedings.filter(isAboutAnother);
  kept.breast_timers = kept.breast_timers.filter(isAboutAnother);
  kept.feeding_schedules = kept.feeding_schedules.filter(isAboutAnother);
  kept.diapers = kept.diapers.filter(isAboutAnother);
  kept.weigh_ins = kept.weigh_ins.filter(isAboutAnother);
}

export const offline = () => new TypeError('Failed to fetch');

/** What the server's answer says of an entry besides what was sent, by the name of its list. */
const ADDED_BY_SERVER: Record<string, object> = {
  feedings: { recipe_milk_volume_ml: null, recipe_formula_scoops: null },
  weigh_ins: { weight_percentile: null, is_age_corrected: false },
};

function answer(kept: Kept, { method, url, body }: RecordedRequest): Response {
  const { pathname, searchParams } = new URL(url);
  const [, , kind, id = '', action] = pathname.split('/');
  const sent = { ...(body as object), id };

  if (kind === 'feedings') return answerEntries('feedings', kept.feedings);
  if (kind === 'diapers') return answerEntries('diapers', kept.diapers);
  if (kind === 'pumpings') return answerEntries('pumpings', kept.pumpings);
  if (kind === 'weigh-ins') return answerEntries('weigh_ins', kept.weigh_ins);
  if (kind === 'household' && method !== 'GET')
    return answerHousehold(kept, method, id, body, action);

  switch (`${method} ${kind}${action ? ` ${action}` : ''}`) {
    case 'GET babies':
      return Response.json({ babies: kept.babies });
    case 'PUT babies':
      return Response.json(replace(kept.babies, { ...sent, is_deleted: false } as Baby));
    case 'DELETE babies': {
      deleteBaby(kept, id);
      const updated_at_ms = Number(searchParams.get('updated_at_ms'));
      return Response.json({ id, is_deleted: true, updated_at_ms });
    }
    case 'GET breast-timers':
      return Response.json({ breast_timers: kept.breast_timers });
    case 'PUT breast-timers': {
      const running = kept.breast_timers.find((timer) => timer.id === id);
      const timer = sent as BreastTimer;
      const has_switched_side = running !== undefined && running.side !== timer.side;
      return Response.json(replace(kept.breast_timers, { ...timer, has_switched_side }));
    }
    case 'PUT breast-timers stop': {
      const [timer] = remove(kept.breast_timers, id);
      if (!timer) return refusal(404, 'That timer is not in your household.');
      const { stopped_at_ms } = body as { stopped_at_ms: number };
      const feeding = breastFeeding({
        id,
        baby_id: timer.baby_id,
        occurred_at_ms: timer.started_at_ms,
        updated_at_ms: stopped_at_ms,
        side: timer.has_switched_side ? 'both' : timer.side,
        duration_secs: Math.round((stopped_at_ms - timer.started_at_ms) / 1000),
      });
      return Response.json(replace(kept.feedings, feeding));
    }
    case 'GET feeding-schedules':
      return Response.json({ feeding_schedules: kept.feeding_schedules });
    case 'PUT feeding-schedules': {
      const schedule = { ...(body as FeedingSchedule), baby_id: id };
      const others = kept.feeding_schedules.filter(({ baby_id }) => baby_id !== id);
      kept.feeding_schedules = [...others, schedule];
      return Response.json(schedule);
    }
    case 'GET stash':
      return Response.json(kept.stash);
    case 'GET fortified-recipe':
      return Response.json(kept.fortified_recipe);
    case 'PUT fortified-recipe':
      kept.fortified_recipe = body as FortifiedRecipe;
      return Response.json(kept.fortified_recipe);
    case 'GET pumping-timers':
      return Response.json({ pumping_timers: kept.pumping_timers });
    case 'PUT pumping-timers':
      return Response.json(replace(kept.pumping_timers, sent as PumpingTimer));
    case 'PUT pumping-timers stop': {
      const [timer] = remove(kept.pumping_timers, id);
      const stopped = kept.pumpings.find((known) => known.id === id);
      if (!timer) return stopped ? Response.json(stopped) : refusal(404, 'That timer is not here.');
      const { stopped_at_ms } = body as { stopped_at_ms: number };
      const timed = pumping({
        id,
        occurred_at_ms: timer.started_at_ms,
        updated_at_ms: stopped_at_ms,
        duration_secs: Math.round((stopped_at_ms - timer.started_at_ms) / 1000),
      });
      return Response.json(replace(kept.pumpings, timed));
    }
    case 'GET household':
      return Response.json(kept.household);
    default:
      return noContent();
  }

  /** Reads, saves and deletes work alike for every kind of entry. */
  function answerEntries<Entry extends Feeding | Diaper | Pumping | WeighIn>(
    list_name: string,
    entries: Entry[],
  ): Response {
    if (method === 'GET') {
      return Response.json({ [list_name]: entries.filter(isInRange(searchParams)).sort(byTime) });
    }
    if (method === 'PUT') {
      const added = { is_deleted: false, caregiver_id: null, ...ADDED_BY_SERVER[list_name] };
      const saved = { ...sent, ...added } as unknown as Entry;
      return Response.json(replace(entries, saved));
    }
    const [deleted] = remove(entries, id);
    const updated_at_ms = Number(searchParams.get('updated_at_ms'));
    const about = deleted && 'baby_id' in deleted ? { baby_id: deleted.baby_id } : {};
    return Response.json({ id, is_deleted: true, updated_at_ms, ...about });
  }
}

/** The household left behind is out of reach, and the fresh one is empty. */
export const FRESH_HOUSEHOLD_ID = '5a1e9c1d-2b7f-4f63-8a4e-9d0b7c3e1f88';

export function moveToFreshHousehold(kept: Kept): void {
  const { signed_in_caregiver_id, caregivers } = kept.household;
  const household: Household = {
    ...kept.household,
    id: FRESH_HOUSEHOLD_ID,
    caregivers: caregivers.filter(({ id }) => id === signed_in_caregiver_id),
    owner_caregiver_id: signed_in_caregiver_id,
  };
  Object.assign(kept, structuredClone(EMPTY), { household, babies: [] });
}

/** Leaving, removing another caregiver (`id` is `caregivers`) and handing the role on. */
function answerHousehold(kept: Kept, method: string, id: string, body: unknown, removed_id = '') {
  const { household } = kept;
  if (method === 'POST') {
    moveToFreshHousehold(kept);
    return Response.json(kept.household);
  }
  // A new object each time: a test may hand the same household to the next one.
  if (method === 'DELETE') {
    const caregivers = household.caregivers.filter((known) => known.id !== removed_id);
    kept.household = { ...household, caregivers };
    return noContent();
  }
  const { caregiver_id } = body as { caregiver_id: string };
  kept.household = { ...household, owner_caregiver_id: caregiver_id };
  return Response.json(kept.household);
}

const byTime = (one: { occurred_at_ms: number }, other: { occurred_at_ms: number }) =>
  one.occurred_at_ms - other.occurred_at_ms;

function replace<Row extends { id: string }>(rows: Row[], row: Row): Row {
  remove(rows, row.id);
  rows.push(row);
  return row;
}

function remove<Row extends { id: string }>(rows: Row[], id: string): Row[] {
  const index = rows.findIndex((row) => row.id === id);
  return index === -1 ? [] : rows.splice(index, 1);
}

function isInRange(query: URLSearchParams) {
  const [from_ms, until_ms] = [Number(query.get('from_ms')), Number(query.get('until_ms'))];
  return (entry: { baby_id?: string; occurred_at_ms: number }) =>
    // A pumping is about no baby.
    (entry.baby_id ?? null) === query.get('baby_id') &&
    entry.occurred_at_ms >= from_ms &&
    entry.occurred_at_ms < until_ms;
}
