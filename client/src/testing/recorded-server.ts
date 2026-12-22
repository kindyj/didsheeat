export interface RecordedRequest {
  method: string;
  url: string;
  token: string | null;
  body: unknown;
}

/** Stands in for `fetch`: gives the replies in order, and keeps what was asked. */
export function recordedServer(...replies: (Response | Error)[]) {
  const requests: RecordedRequest[] = [];
  const send: typeof fetch = async (url, init) => {
    requests.push({
      method: init?.method ?? 'GET',
      url: String(url),
      token: new Headers(init?.headers).get('authorization'),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const reply = replies.shift();
    if (!reply) throw new Error(`No reply was prepared for ${String(url)}`);
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { requests, send };
}

export const noContent = () => new Response(null, { status: 204 });
export const refusal = (status: number, error: string) => Response.json({ error }, { status });
