import type { Services } from '@/services';

/**
 * Signs this device out, whether or not the server can be reached: it is told of the session's end
 * now, or later if it does not answer.
 */
export async function signOut({ session, sign_outs }: Pick<Services, 'session' | 'sign_outs'>) {
  const token = session.getToken();
  if (token !== undefined) await sign_outs.add(token);
  await session.end();
  void sign_outs.sendAll();
}
