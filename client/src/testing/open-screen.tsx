import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

import { act, type ReactElement, type ReactNode } from 'react';
import type { AppStateStatus } from 'react-native';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { createSession } from '@/auth';
import { createServices, ServicesContext } from '@/services';
import type { TextStorage } from '@/storage';
import { memoryStorage } from './memory-storage';
import { app_state_listeners, shown_buttons, shown_inputs } from './react-native';
import { recordedServer } from './recorded-server';
import { router_stub } from './screen-stubs';
import { smallContainer } from './small-document';

interface Opening {
  /** What follows the `#` in the address. */
  fragment?: string;
  /** Signs the device in with this token first. */
  token?: string;
  /** What the server answers, in order. */
  replies?: (Response | Error)[];
  storage?: TextStorage;
  /** Leaves loading the session to the screen, as when the app has just been opened. */
  is_app_start?: boolean;
}

let closeLastScreen = () => {};

/** Puts a screen on a page, works its controls, and shows what came of it. */
export async function openScreen(
  screen: ReactElement,
  { fragment, token, replies = [], storage = memoryStorage(), is_app_start = false }: Opening = {},
) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  await settle(closeLastScreen);

  if (token !== undefined) await createSession(storage).start(token);
  const { requests, send } = recordedServer(...replies);
  const services = createServices({ base_url: 'https://example.test', storage, send });
  if (!is_app_start) await services.session.load();
  router_stub.visited.length = 0;
  router_stub.setParams(fragment === undefined ? {} : { '#': fragment });

  const container = smallContainer();
  const root = createRoot(container);
  closeLastScreen = () => root.unmount();
  await settle(() =>
    root.render(<ServicesContext.Provider value={services}>{screen}</ServicesContext.Provider>),
  );

  return {
    /** The words on the page now. */
    text: () => container.textContent,
    requests,
    session: services.session,
    visited: router_stub.visited,
    /** What follows the `#` in the address now. */
    fragment: () => router_stub.params['#'],
    openFragment: (new_fragment: string) =>
      settle(() => router_stub.setParams({ '#': new_fragment })),
    changeAppState: (state: AppStateStatus) =>
      settle(() => app_state_listeners.forEach((listener) => listener(state))),
    type(label: string, text: string) {
      const input = [...shown_inputs].find((shown) => shown.accessibilityLabel === label);
      assert.ok(input?.onChangeText, `a field labelled ${label}`);
      input.onChangeText(text);
    },
    press(label: string) {
      const button = [...shown_buttons].find(({ children }) => isLabelled(children, label));
      assert.ok(button?.onPress, `a button labelled ${label}`);
      // A form's button takes nothing from the press.
      return settle(button.onPress as () => void);
    },
  };
}

/** Does something, and waits until the page and the server have caught up with it. */
async function settle(step: () => void) {
  await act(async () => {
    step();
    await setImmediate();
  });
}

function isLabelled(children: unknown, label: string): boolean {
  return renderToStaticMarkup(<>{children as ReactNode}</>).includes(`>${label}<`);
}
