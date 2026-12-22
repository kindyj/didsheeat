import { healthReplySchema, type HealthReply } from '@didsheeat/shared';

export interface Api {
  getHealth(): Promise<HealthReply>;
}

/** Calls the server's routes below `base_url`. A test passes its own `send` in place of `fetch`. */
export function createApi(base_url: string, send: typeof fetch = fetch): Api {
  async function getJson(path: string): Promise<unknown> {
    const response = await send(`${base_url}/api${path}`);
    if (!response.ok) throw new Error(`GET ${path} answered ${response.status}`);
    return response.json();
  }

  return {
    getHealth: async () => healthReplySchema.parse(await getJson('/health')),
  };
}
