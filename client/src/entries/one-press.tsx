import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, Problem, useSend } from '@/ui';

interface OnePressProps<Write> {
  title?: string;
  /** On the button that sends again what the server did not get. */
  again_label: string;
  /** Sends what a press made, and reads the household again. */
  save: (id: string, write: Write) => Promise<void>;
  /** The buttons, each of which gives `press` what it stands for. */
  children: (press: (write: Write) => void, is_sending: boolean) => ReactNode;
}

/** Buttons that each save something at once, with no form. */
export function OnePress<Write>({ title, again_label, save, children }: OnePressProps<Write>) {
  const { device } = useServices();
  const theme = useTheme();
  const { is_sending, problem, send } = useSend();
  // As it was pressed, id and all, until the server has it.
  const [unsent, setUnsent] = useState<{ id: string; write: Write }>();

  const sendPressed = (pressed: { id: string; write: Write }) =>
    send(async () => {
      await save(pressed.id, pressed.write);
      setUnsent(undefined);
    });

  function press(write: Write) {
    const pressed = { id: device.makeId(), write };
    setUnsent(pressed);
    void sendPressed(pressed);
  }

  return (
    <View style={styles.group}>
      {title && <Text style={[styles.title, { color: theme.text }]}>{title}</Text>}
      {unsent && !is_sending ? (
        <>
          <Problem words={problem} />
          <ButtonRow>
            <Button label={again_label} onPress={() => void sendPressed(unsent)} />
            <Button label="Cancel" tone="plain" onPress={() => setUnsent(undefined)} />
          </ButtonRow>
        </>
      ) : (
        <ButtonRow>{children(press, is_sending)}</ButtonRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  title: { fontSize: 17 },
});
