import assert from 'node:assert/strict';

import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { createServices, ServicesContext } from '@/services';
import { memoryStorage } from './memory-storage';
import { rendered_buttons, rendered_inputs } from './react-native';
import { recordedServer } from './recorded-server';
import { router_stub } from './screen-stubs';

interface Opening {
  /** What follows the `#` in the address. */
  fragment?: string;
  /** Signs the device in with this token first. */
  token?: string;
  /** What the server answers, in order. */
  replies?: (Response | Error)[];
}

/**
 * Renders a screen once, as it first appears, runs what it does on focus, and works its controls. Nothing renders again, so a
 * test looks at what was sent, the session and where the caregiver was taken.
 */
export async function openScreen(
  screen: ReactElement,
  { fragment, token, replies = [] }: Opening = {},
) {
  const { requests, send } = recordedServer(...replies);
  const services = createServices({
    base_url: 'https://example.test',
    storage: memoryStorage(),
    send,
  });
  const { session } = services;
  await session.load();
  if (token !== undefined) await session.start(token);

  router_stub.visited.length = 0;
  router_stub.params = fragment === undefined ? {} : { '#': fragment };
  router_stub.focus_effects.length = 0;
  rendered_buttons.length = 0;
  rendered_inputs.length = 0;
  const page = renderToStaticMarkup(
    <ServicesContext.Provider value={services}>{screen}</ServicesContext.Provider>,
  );
  for (const effect of router_stub.focus_effects) effect();
  const inputs = [...rendered_inputs];
  const buttons = [...rendered_buttons];

  return {
    page,
    /** The address's parameters once the screen has settled. */
    params: router_stub.params,
    requests,
    session,
    visited: router_stub.visited,
    type(label: string, text: string) {
      const input = inputs.find(({ accessibilityLabel }) => accessibilityLabel === label);
      assert.ok(input?.onChangeText, `a field labelled ${label}`);
      input.onChangeText(text);
    },
    async press(label: string) {
      const button = buttons.find(({ children }) => isLabelled(children, label));
      assert.ok(button?.onPress, `a button labelled ${label}`);
      // A form's handler ends when its request does, and takes nothing from the press.
      await (button.onPress as () => Promise<void>)();
    },
  };
}

function isLabelled(children: unknown, label: string): boolean {
  return renderToStaticMarkup(<>{children as ReactNode}</>).includes(`>${label}<`);
}
