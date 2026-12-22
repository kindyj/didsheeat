import assert from 'node:assert/strict';

import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { createApi } from '@/api';
import { createSession } from '@/auth';
import { ServicesContext } from '@/services';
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
 * Renders a screen once, as it first appears, and works its controls. Nothing renders again, so a
 * test looks at what was sent, the session and where the caregiver was taken.
 */
export async function openScreen(
  screen: ReactElement,
  { fragment, token, replies = [] }: Opening = {},
) {
  const { requests, send } = recordedServer(...replies);
  const session = createSession(memoryStorage());
  await session.load();
  if (token !== undefined) await session.start(token);
  const api = createApi({ base_url: 'https://example.test', session, send });

  router_stub.visited.length = 0;
  router_stub.params = fragment === undefined ? {} : { '#': fragment };
  rendered_buttons.length = 0;
  rendered_inputs.length = 0;
  const page = renderToStaticMarkup(
    <ServicesContext.Provider value={{ api, session }}>{screen}</ServicesContext.Provider>,
  );
  const inputs = [...rendered_inputs];
  const buttons = [...rendered_buttons];

  return {
    page,
    requests,
    session,
    visited: router_stub.visited,
    type(label: string, text: string) {
      const input = inputs.find(({ accessibilityLabel }) => accessibilityLabel === label);
      assert.ok(input?.onChangeText, `a field labelled ${label}`);
      input.onChangeText(text);
    },
    async press(label: string) {
      const button = buttons.find(({ children }) => readLabel(children) === label);
      assert.ok(button?.onPress, `a button labelled ${label}`);
      // A form's handler ends when its request does, and takes nothing from the press.
      await (button.onPress as () => Promise<void>)();
    },
  };
}

function readLabel(children: unknown): string {
  return renderToStaticMarkup(<>{children as ReactNode}</>).replace(/<[^>]*>/g, '');
}
