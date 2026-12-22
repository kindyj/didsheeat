import { createContext, useContext, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { createApi, type Api } from '@/api';
import { createSession, type Session, type SessionStatus } from '@/auth/session';
import { webStorage } from '@/storage';

export interface Services {
  api: Api;
  session: Session;
}

// The website calls the origin it was loaded from. The iPhone app has no origin.
const default_base_url = Platform.OS === 'web' ? '' : 'https://didsheeat.com';

function createServices(): Services {
  const session = createSession(webStorage);
  const base_url = process.env.EXPO_PUBLIC_API_URL ?? default_base_url;
  return { session, api: createApi({ base_url, session }) };
}

/** What the screens use to reach the server and the device. A test provides its own. */
export const ServicesContext = createContext(createServices());

export function useServices(): Services {
  return useContext(ServicesContext);
}

export function useSessionStatus(): SessionStatus {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, session.getStatus, session.getStatus);
}
