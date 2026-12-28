import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem } from '@/ui';
import { useOnePress, type OnePressState } from './use-one-press';

interface OnePressProps<Write> {
  title: string;
  /** On the button that sends again what the server did not get. */
  again_label: string;
  /** Sends what a press made, and reads the household again. */
  save: (id: string, write: Write) => Promise<void>;
  /** The buttons, each of which gives `press` what it stands for. */
  children: (press: (write: Write) => void, is_sending: boolean) => ReactNode;
  /** A button at the end of the row that has nothing to do with these, and so always stays. */
  beside: ReactNode;
}

/** Buttons that each save something at once, with no form. */
export function OnePress<Write>(props: OnePressProps<Write>) {
  const { title, again_label, save, children, beside } = props;
  const theme = useTheme();
  const one_press = useOnePress(save);
  return (
    <View style={styles.group}>
      <Text style={[styles.title, { color: theme.quiet }]}>{title}</Text>
      <UnsentPress one_press={one_press} again_label={again_label} />
      <ButtonRow>
        {!one_press.has_unsent && children(one_press.press, one_press.is_sending)}
        {beside}
      </ButtonRow>
    </View>
  );
}

interface UnsentPressProps {
  one_press: Pick<OnePressState<unknown>, 'problem' | 'has_unsent' | 'sendAgain' | 'cancel'>;
  again_label: string;
}

/** What went wrong with a press that did not get through, and the way to send it again or not. */
export function UnsentPress({ one_press, again_label }: UnsentPressProps) {
  const { problem, has_unsent, sendAgain, cancel } = one_press;
  if (!has_unsent) return null;
  return (
    <View style={styles.group}>
      <Problem words={problem} />
      <ButtonRow>
        <Button label={again_label} onPress={sendAgain} />
        <Button label="Cancel" tone="plain" onPress={cancel} />
      </ButtonRow>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  title: { fontSize: 15, lineHeight: 20 },
});
