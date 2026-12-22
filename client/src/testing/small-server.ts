import type { Baby, BreastTimer, Feeding } from '@didsheeat/shared';

import { BABY, breastFeeding } from './entries';
import { noContent, refusal, type RecordedRequest } from './recorded-server';

interface Kept {
  babies: Baby[];
  feedings: Feeding[];
  breast_timers: BreastTimer[];
}

export const CAREGIVER_ID = '7d3f0c52-6a0e-4a53-9a55-0f6a4a0f7b11';

/**
 * Stands in for `fetch` where a screen reads again what it wrote: it keeps a household's rows and
 * answers as the server does, without its checks.
 */
export function smallServer(first_kept: Partial<Kept> = {}) {
  const requests: RecordedRequest[] = [];
  let held: Promise<void> = Promise.resolve();
  const server = {
    requests,
    kept: { babies: [BABY], feedings: [], breast_timers: [], ...first_kept } as Kept,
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
    /** The changes sent, without the reads. */
    writes: () => requests.filter(({ method }) => method !== 'GET'),
  };
  return server;
}

export const offline = () => new TypeError('Failed to fetch');

function answer(kept: Kept, { method, url, body }: RecordedRequest): Response {
  const { pathname, searchParams } = new URL(url);
  const [, , kind, id = '', action] = pathname.split('/');
  const sent = { ...(body as object), id };

  switch (`${method} ${kind}${action ? ` ${action}` : ''}`) {
    case 'GET babies':
      return Response.json({ babies: kept.babies });
    case 'PUT babies':
      return Response.json(replace(kept.babies, sent as Baby));
    case 'GET feedings':
      return Response.json({ feedings: kept.feedings.filter(isInRange(searchParams)) });
    case 'PUT feedings':
      return Response.json(
        replace(kept.feedings, { ...sent, is_deleted: false, caregiver_id: null } as Feeding),
      );
    case 'DELETE feedings': {
      const [deleted] = remove(kept.feedings, id);
      const updated_at_ms = Number(searchParams.get('updated_at_ms'));
      return Response.json({ id, is_deleted: true, baby_id: deleted?.baby_id, updated_at_ms });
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
    case 'GET household':
      return Response.json({
        id: '0b9d4f0e-55c1-4c36-8f5e-6a1d5d0a2c22',
        display_units: 'us',
        caregivers: [{ id: CAREGIVER_ID, email: 'ada@example.test', joined_at_ms: 1 }],
        signed_in_caregiver_id: CAREGIVER_ID,
      });
    default:
      return noContent();
  }
}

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
  return ({ baby_id, occurred_at_ms }: Feeding) =>
    baby_id === query.get('baby_id') && occurred_at_ms >= from_ms && occurred_at_ms < until_ms;
}
