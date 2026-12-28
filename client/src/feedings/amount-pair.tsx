import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/theme';
import { amountFit, type AmountFit } from './amount-fit';

const GAP = 8;
const BORDER = 1;
const PADDING = 13;
const SMALL_SIZE = 28;
const LARGE_SIZE = 42;

export interface Amount {
  label: string;
  amount: string;
  detail: string;
  is_large: boolean;
}

/**
 * Two amounts side by side, or one above the other where they would not fit. An amount is a dose,
 * so it is never cut off: it has no limit of lines, and both are measured first, out of sight,
 * which goes by the text size set on the phone as well as by the width of the screen.
 */
export function AmountPair({ amounts }: { amounts: [Amount, Amount] }) {
  const [row_width, setRowWidth] = useState(0);
  const [widest, setWidest] = useState(0);
  const inside = (width: number) => width - 2 * (PADDING + BORDER);
  const fit =
    row_width > 0 && widest > 0
      ? amountFit({ widest, half: inside((row_width - GAP) / 2), whole: inside(row_width) })
      : { is_stacked: false, scale: 1 };
  const widthOf = (event: LayoutChangeEvent) => event.nativeEvent.layout.width;
  return (
    <View
      style={[styles.row, fit.is_stacked && styles.stacked]}
      onLayout={(event) => setRowWidth(widthOf(event))}
    >
      {amounts.map((amount) => (
        <AmountBox key={amount.label} {...amount} fit={fit} />
      ))}
      <View aria-hidden style={styles.unseen}>
        <View style={styles.oneLine}>
          <View style={styles.widest} onLayout={(event) => setWidest(widthOf(event))}>
            {amounts.map(({ label, amount, is_large }) => (
              <Text key={label} style={[styles.amount, is_large && styles.large]}>
                {amount}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function AmountBox({ label, amount, detail, is_large, fit }: Amount & { fit: AmountFit }) {
  const theme = useTheme();
  const words_color = { color: is_large ? theme.text : theme.quiet };
  const box_colors = is_large
    ? { backgroundColor: theme.raised, borderColor: theme.raised }
    : { borderColor: theme.divider };
  const fontSize = Math.floor((is_large ? LARGE_SIZE : SMALL_SIZE) * fit.scale);
  return (
    <View style={[styles.box, !fit.is_stacked && styles.half, box_colors]}>
      <Text style={[styles.label, is_large && styles.strong, words_color]}>{label}</Text>
      <Text style={[styles.amount, is_large && styles.large, { color: theme.text, fontSize }]}>
        {amount}
      </Text>
      <Text style={[styles.detail, words_color]}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP, marginTop: 10 },
  stacked: { flexDirection: 'column' },
  box: {
    borderWidth: BORDER,
    borderRadius: 16,
    paddingVertical: 7,
    paddingHorizontal: PADDING,
  },
  half: { flex: 1 },
  label: { fontSize: 16, lineHeight: 21 },
  strong: { fontWeight: '600' },
  amount: { fontSize: SMALL_SIZE, lineHeight: 46, letterSpacing: -1 },
  large: { fontSize: LARGE_SIZE, fontWeight: '700' },
  detail: { fontSize: 15, lineHeight: 20 },
  unseen: { position: 'absolute', left: 0, right: 0, height: 0, overflow: 'hidden', opacity: 0 },
  // Wider than any amount at any text size, so that none of them wraps while it is measured.
  oneLine: { width: 2000 },
  widest: { alignSelf: 'flex-start' },
});
