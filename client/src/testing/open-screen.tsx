import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

import { act, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, type AppStateStatus } from 'react-native';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { createSession } from '@/auth';
import { createServices, loadKept, ServicesContext } from '@/services';
import type { Browser } from '@/browser';
import type { NewBuild } from '@/install';
import type { TextStorage } from '@/storage';
import { memoryStorage } from './memory-storage';
import {
  app_state_listeners,
  phone,
  shown_buttons,
  shown_inputs,
  shown_texts,
  shown_views,
} from './react-native';
import { recordedServer } from './recorded-server';
import { stillDevice } from './still-device';
import { router_stub } from './screen-stubs';
import { smallContainer } from './small-document';

interface Opening {
  /** What follows the `#` in the address. */
  fragment?: string;
  /** Signs the device in with this token first. */
  token?: string;
  /** What the server answers, in order. */
  replies?: (Response | Error)[];
  /** What answers in place of `replies`. */
  server?: Pick<ReturnType<typeof recordedServer>, 'requests' | 'send'>;
  storage?: TextStorage;
  /** The device’s time zone, in minutes ahead of UTC. */
  utc_offset_mins?: number;
  new_build?: NewBuild;
  /** The browser tab, whose address gives the screen its parameters. Without one it is the iPhone app. */
  browser?: Browser & { address: string };
  /** The height of the phone, in points. */
  phone_height?: number;
  /** How much larger than usual the phone's text is set. */
  font_scale?: number;
  /** Leaves loading the session to the screen, as when the app has just been opened. */
  is_app_start?: boolean;
  /** Shows the screen as the router does when a sign-in opens the guard in front of it. */
  is_brought_by_guard?: boolean;
}

let closeLastScreen = () => {};

/** Puts a screen on a page, works its controls, and shows what came of it. */
export async function openScreen(
  screen: ReactElement,
  {
    fragment,
    token,
    replies = [],
    server = recordedServer(...replies),
    storage = memoryStorage(),
    utc_offset_mins,
    new_build,
    browser,
    phone_height = 844,
    font_scale = 1,
    is_app_start = false,
    is_brought_by_guard = false,
  }: Opening = {},
) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  await settle(closeLastScreen);

  if (token !== undefined) await createSession(storage).start(token);
  const { requests, send } = server;
  const device = stillDevice(utc_offset_mins);
  const services = createServices({
    base_url: 'https://example.test',
    storage,
    device,
    browser,
    send,
    ...(new_build && { new_build }),
  });
  if (!is_app_start) await loadKept(services);
  router_stub.visited.length = 0;
  router_stub.setParams({
    ...(browser && Object.fromEntries(new URL(browser.address).searchParams)),
    ...(fragment !== undefined && { '#': fragment }),
  });
  router_stub.setFocused(true, is_brought_by_guard);

  phone.height = phone_height;
  phone.fontScale = font_scale;
  const container = smallContainer();
  const root = createRoot(container);
  closeLastScreen = () => root.unmount();
  await settle(() =>
    root.render(<ServicesContext.Provider value={services}>{screen}</ServicesContext.Provider>),
  );

  return {
    /** The words on the page now. */
    text: () => container.textContent,
    /** What each piece of text with exactly these words was given, with its styles made one. */
    textsReading: (words: string) =>
      [...shown_texts]
        .filter(({ children }) => children === words)
        .map((props) => ({ ...props, style: StyleSheet.flatten(props.style) ?? {} })),
    /** What each plain area on the page was given, with its styles made one. */
    areas: () =>
      [...shown_views].map((props) => ({ ...props, style: StyleSheet.flatten(props.style) ?? {} })),
    /** Does what a finger or the phone would to something on the page, such as telling its width. */
    happen: settle,
    /** The links on the page now, and where they lead. */
    links: () => container.links,
    requests,
    services,
    session: services.session,
    /** Moves the device's clock on, and lets what waits for it happen. */
    passTime: (duration_ms: number) => settle(() => device.passTime(duration_ms)),
    visited: router_stub.visited,
    /** Puts another screen in front of this one, or takes it away again. */
    setFocused: (is_focused: boolean) => settle(() => router_stub.setFocused(is_focused)),
    /** Waits for what was let go, such as a held answer. */
    catchUp: () => settle(() => {}),
    /** The parameters the router holds now, and would write into the address. */
    params: () => Object.entries(router_stub.params).filter(([, held]) => held !== undefined),
    /** What follows the `#` in the address now. */
    fragment: () => router_stub.params['#'],
    openFragment: (new_fragment: string) =>
      settle(() => router_stub.setParams({ '#': new_fragment })),
    /** Gives the screen the parameters of another address, as a link to the same screen does. */
    openParams: (params: Record<string, string>) => settle(() => router_stub.setParams(params)),
    changeAppState: (state: AppStateStatus) =>
      settle(() => app_state_listeners.forEach((listener) => listener(state))),
    field: findField,
    /** What a button or a choice on the page was given. */
    button: findButton,
    /** How the one button heard in these words is heard in full. */
    buttonMatching(heard: RegExp): string {
      const labels = [...shown_buttons].map(({ accessibilityLabel }) => accessibilityLabel ?? '');
      const [label, ...others] = labels.filter((known) => heard.test(known));
      assert.ok(label !== undefined && others.length === 0, `one button heard as ${heard}`);
      return label;
    },
    type(label: string, text: string) {
      const { onChangeText } = findField(label);
      assert.ok(onChangeText, `a field to type in labelled ${label}`);
      return settle(() => onChangeText(text));
    },
    press(label: string) {
      const { onPress } = findButton(label);
      assert.ok(onPress, `a button to press labelled ${label}`);
      // A form's button takes nothing from the press.
      return settle(onPress as () => void);
    },
    /** Whether a button is there but does nothing. `press` works it all the same. */
    isDisabled: (label: string) => findButton(label).disabled === true,
  };
}

/** What a button on the page was given. */
function findButton(label: string) {
  const button = [...shown_buttons].find(
    ({ accessibilityLabel, children }) =>
      accessibilityLabel === label || isLabelled(children, label),
  );
  assert.ok(button, `a button labelled ${label}`);
  return button;
}

/** What a field on the page was given. */
function findField(label: string) {
  const input = [...shown_inputs].find((shown) => shown.accessibilityLabel === label);
  assert.ok(input, `a field labelled ${label}`);
  return input;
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
