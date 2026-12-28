import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { readPastWhen, whenAt, WhenField } from '@/days';
import { useServices } from '@/services';
import { Button, Paragraph, Problem, Sheet, ShownError, useSend } from '@/ui';

interface EarlierEndProps {
  /** Which timer it is, such as `Pumping, since 3:10 am`. */
  title: string;
  started_at_ms: number;
  /** Stops it on the server and shows what came of it. */
  stop: (stopped_at_ms: number) => Promise<void>;
}

interface EarlierEndSheetProps extends EarlierEndProps {
  is_open: boolean;
  onClose: () => void;
}

/** For a timer that was not stopped when it ended. */
export function EarlierEnd({ is_open, onClose, ...props }: EarlierEndSheetProps) {
  return (
    <Sheet title="When did it end?" is_open={is_open} onClose={onClose}>
      <EarlierEndForm {...props} />
    </Sheet>
  );
}

/** It starts out at the start, so that an end has to be chosen. */
function EarlierEndForm({ title, started_at_ms, stop }: EarlierEndProps) {
  const { device } = useServices();
  const { is_sending, problem, send } = useSend();
  const [when, setWhen] = useState(() => whenAt(started_at_ms, device.utcOffsetMinsAt));

  const save = () =>
    send(async () => {
      const stopped_at_ms = readPastWhen(when, device);
      if (stopped_at_ms <= started_at_ms) throw new ShownError('Choose a time after it started.');
      await stop(stopped_at_ms);
    });

  return (
    <View style={styles.form}>
      <Paragraph>{title}</Paragraph>
      <WhenField label="Time it ended" when={when} onChange={setWhen} />
      <Problem words={problem} />
      <Button label="Save the end" is_disabled={is_sending} onPress={() => void save()} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 10 } });
