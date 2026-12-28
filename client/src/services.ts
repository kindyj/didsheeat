import { createContext, useContext, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { createApi, type Api } from '@/api';
import { createSession, type Session, type SessionStatus } from '@/auth/session';
import { createSignOuts, type SignOuts } from '@/auth/sign-outs';
import { browserFor, type Browser } from '@/browser';
import { systemDevice, type Device } from '@/device';
import { createShownHousehold, type ShownHousehold } from '@/households/shown-household';
import { newBuildFor, NO_NEW_BUILD, type NewBuild } from '@/install/new-build';
import { createKeptChoice, storageFor, type KeptChoice, type TextStorage } from '@/storage';
import { readThemeName, type ThemeName } from '@/theme/palettes';
import { readDisplayUnits, type DisplayUnits } from '@/units';

export interface Services {
  api: Api;
  session: Session;
  sign_outs: SignOuts;
  device: Device;
  new_build: NewBuild;
  /** The browser the website runs in. The iPhone app has none. */
  browser: Browser | undefined;
  /** What the caregiver chose on this device. */
  theme_name: KeptChoice<ThemeName>;
  display_units: KeptChoice<DisplayUnits>;
  /** Empty until chosen, on the weigh-in page or in the settings: weigh-ins are then in `display_units`. */
  weigh_in_units: KeptChoice<DisplayUnits | ''>;
  /** The id of the baby last switched to, or nothing. */
  chosen_baby_id: KeptChoice<string>;
  /** Told when the household changes or a baby is deleted, so that nothing of the old one stays. */
  shown_household: ShownHousehold;
}

// The website calls the origin it was loaded from. The iPhone app has no origin.
const default_base_url = Platform.OS === 'web' ? '' : 'https://didsheeat.com';

interface ServicesOptions {
  base_url: string;
  storage: TextStorage;
  device: Device;
  new_build?: NewBuild;
  browser?: Browser | undefined;
  send?: typeof fetch;
}

export function createServices({
  storage,
  device,
  new_build = NO_NEW_BUILD,
  browser,
  ...options
}: ServicesOptions): Services {
  const session = createSession(storage);
  // An answer means the server can be reached, so it is time to send what is waiting.
  const api = createApi({ ...options, session, onAnswer: () => void sign_outs.sendAll() });
  const sign_outs = createSignOuts({ storage, signOut: api.signOut });
  const chosen_baby_id = createKeptChoice({
    storage,
    key: 'chosen_baby_id',
    first_value: '',
    read: (text) => text,
  });
  return {
    api,
    session,
    sign_outs,
    device,
    new_build,
    browser,
    theme_name: createKeptChoice<ThemeName>({
      storage,
      key: 'theme',
      first_value: 'dark',
      read: readThemeName,
    }),
    display_units: createKeptChoice<DisplayUnits>({
      storage,
      key: 'display_units',
      first_value: 'metric',
      read: readDisplayUnits,
    }),
    weigh_in_units: createKeptChoice<DisplayUnits | ''>({
      storage,
      key: 'weigh_in_units',
      first_value: '',
      read: readDisplayUnits,
    }),
    chosen_baby_id,
    shown_household: createShownHousehold({
      forgetKept: () => void chosen_baby_id.forget(),
      forgetBaby: (baby_id) => {
        if (chosen_baby_id.get() === baby_id) void chosen_baby_id.forget();
      },
    }),
  };
}

/** Reads what this device kept: the choices first, since the session decides when to show a screen. */
export async function loadKept(services: Services): Promise<void> {
  const { theme_name, display_units, weigh_in_units, chosen_baby_id, session } = services;
  const choices = [theme_name, display_units, weigh_in_units, chosen_baby_id];
  await Promise.all(choices.map((choice) => choice.load()));
  await session.load();
}

/** What the screens use to reach the server and the device. A test provides its own. */
export const ServicesContext = createContext(
  createServices({
    base_url: process.env.EXPO_PUBLIC_API_URL ?? default_base_url,
    storage: storageFor(Platform.OS),
    device: systemDevice,
    new_build: newBuildFor(Platform.OS),
    browser: browserFor(Platform.OS),
  }),
);

export function useServices(): Services {
  return useContext(ServicesContext);
}

export function useSessionStatus(): SessionStatus {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, session.getStatus, session.getStatus);
}

/** The caregiver's choice now, and again whenever it changes. */
export function useChoice<Value extends string>(choice: KeptChoice<Value>): Value {
  return useSyncExternalStore(choice.subscribe, choice.get, choice.get);
}
