import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement, type ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { renderToStaticMarkup } from 'react-dom/server';

import { openScreen } from '../testing/index.ts';
import { AmountPair, type Amount } from './amount-pair.tsx';

const AMOUNTS: [Amount, Amount] = [
  { label: 'Next feeding', amount: '150 ml', detail: 'at 4:10 am', is_large: true },
  { label: 'If fed now', amount: '100 ml', detail: 'after 2 h', is_large: false },
];

/** Opens the pair, and tells it how wide its row is and how wide the wider amount is. */
async function openPair(row_width: number, widest: number) {
  const opened = await openScreen(createElement(AmountPair, { amounts: AMOUNTS }));
  const measured = opened.areas().filter(({ onLayout }) => onLayout);
  assert.equal(measured.length, 2);
  await opened.happen(() => {
    for (const { onLayout, style } of measured) {
      const width = style.flexDirection ? row_width : widest;
      onLayout?.({ nativeEvent: { layout: { width } } } as LayoutChangeEvent);
    }
  });
  const row = () => opened.areas().find(({ onLayout, style }) => onLayout && style.flexDirection);
  const sizeOf = (amount: string) => opened.textsReading(amount).map(({ style }) => style.fontSize);
  return { ...opened, row, sizeOf };
}

test('amounts that fit are side by side at their full sizes', async () => {
  const { row, sizeOf } = await openPair(350, 100);
  assert.equal(row()?.style.flexDirection, 'row');
  assert.deepEqual(sizeOf('150 ml'), [42, 42]);
  assert.deepEqual(sizeOf('100 ml'), [28, 28]);
});

test('amounts too wide for half the row are both set smaller', async () => {
  // Half of a 350 point row holds 143 points inside its box, and 178 points are needed.
  const { row, sizeOf } = await openPair(350, 178);
  assert.equal(row()?.style.flexDirection, 'row');
  assert.ok(sizeOf('150 ml').includes(33), String(sizeOf('150 ml')));
  assert.ok(sizeOf('100 ml').includes(22), String(sizeOf('100 ml')));
});

test('amounts that would be set too small side by side go one above the other', async () => {
  const { row, sizeOf, areas } = await openPair(350, 299);
  assert.equal(row()?.style.flexDirection, 'column');
  assert.deepEqual(sizeOf('150 ml'), [42, 42]);
  // Each box has the row to itself, and takes its height from what it holds.
  const boxes = areas().filter(({ style }) => style.borderRadius);
  assert.equal(boxes.length, 2);
  for (const { style } of boxes) assert.equal(style.flex, undefined);
});

test('the copy that is measured is hidden from a screen reader', async () => {
  const { areas } = await openScreen(createElement(AmountPair, { amounts: AMOUNTS }));
  // The copy is the one area that holds both amounts and none of the words around them.
  const hidden = areas().filter(({ 'aria-hidden': is_hidden, children }) => {
    const words = renderToStaticMarkup(createElement('div', null, children as ReactNode));
    return is_hidden && words.includes('150 ml') && words.includes('100 ml');
  });
  assert.equal(hidden.length, 1);
});
