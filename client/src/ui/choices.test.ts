import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet, type TextStyle } from 'react-native';

import { ServicesContext } from '../services.ts';
import { openScreen } from '../testing/index.ts';
import { PALETTES } from '../theme/index.ts';
import { CheckRow, ChoiceRow } from './index.ts';

const CHOICES = [
  { value: 'warm', label: 'Warm' },
  { value: 'cold', label: 'Cold' },
] as const;

const styleOf = ({ style }: { style?: unknown }) =>
  StyleSheet.flatten(style as TextStyle | TextStyle[]) ?? {};

/** A row on a page, and its markup, which says what a screen reader is told of it. */
async function openRow(row: ReactElement) {
  const { button, press, services } = await openScreen(row);
  const provided = createElement(ServicesContext.Provider, { value: services }, row);
  return { button, press, markup: renderToStaticMarkup(provided) };
}

for (const [kind, group_role, role, makeRow] of [
  [
    'one of a few',
    'radiogroup',
    'radio',
    (pressed: unknown[]) =>
      createElement(ChoiceRow<'warm' | 'cold'>, {
        label: 'Bottle',
        choices: CHOICES,
        value: 'cold',
        onChoose: (value) => pressed.push(value),
      }),
  ],
  [
    'any number of a few',
    'group',
    'checkbox',
    (pressed: unknown[]) =>
      createElement(CheckRow<'warm' | 'cold'>, {
        label: 'Bottle',
        choices: CHOICES,
        values: ['cold'],
        onChange: (values) => pressed.push(values),
      }),
  ],
] as const) {
  test(`a row for ${kind} is named, and marks what is chosen to the eye and to a screen reader`, async () => {
    const pressed: unknown[] = [];
    const { button, press, markup } = await openRow(makeRow(pressed));
    assert.ok(markup.includes(`role="${group_role}"`));
    assert.ok(markup.includes('aria-label="Bottle"'));
    assert.ok(markup.includes('>Bottle<'));
    for (const [label, is_chosen] of [
      ['Warm', false],
      ['Cold', true],
    ] as const) {
      const props = button(label);
      assert.equal(props.role, role);
      assert.equal(props['aria-checked'], is_chosen);
      const { lamp, line, on_fill, text } = PALETTES.dark;
      const { backgroundColor, borderColor } = styleOf(props);
      assert.equal(backgroundColor, is_chosen ? lamp : 'transparent');
      assert.equal(borderColor, is_chosen ? lamp : line);
      const words = props.children as ReactElement<{ style: unknown }>;
      assert.equal(styleOf(words.props).color, is_chosen ? on_fill : text);
    }
    await press('Warm');
    assert.deepEqual(pressed, [role === 'radio' ? 'warm' : ['warm', 'cold']]);
  });
}
