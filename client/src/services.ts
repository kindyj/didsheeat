import { createContext, useContext, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { createApi, type Api } from '@/api';
import { createSession, type Session, type SessionStatus } from '@/auth/session';
import { createSignOuts, type SignOuts } from '@/auth/sign-outs';
import { storageFor, type TextStorage } from '@/storage';

export interface Services {
  api: Api;
  session: Session;
  sign_outs: SignOuts;
}

// The website calls the origin it was loaded from. The iPhone app has no origin.
const default_base_url = Platform.OS === 'web' ? '' : 'https://didsheeat.com';

interface ServicesOptions {
  base_url: string;
  storage: TextStorage;
  send?: typeof fetch;
}

export function createServices({ storage, ...options }: ServicesOptions): Services {
  const session = createSession(storage);
  // An answer means the server can be reached, so it is time to send what is waiting.
  const api = createApi({ ...options, session, onAnswer: () => void sign_outs.sendAll() });
  const sign_outs = createSignOuts({ storage, signOut: api.signOut });
  return { api, session, sign_outs };
}

/** What the screens use to reach the server and the device. A test provides its own. */
export const ServicesContext = createContext(
  createServices({
    base_url: process.env.EXPO_PUBLIC_API_URL ?? default_base_url,
    storage: storageFor(Platform.OS),
  }),
);

export function useServices(): Services {
  return useContext(ServicesContext);
}

export function useSessionStatus(): SessionStatus {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, session.getStatus, session.getStatus);
}
