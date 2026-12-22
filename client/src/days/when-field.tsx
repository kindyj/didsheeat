import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/services';
import { useTheme } from '@/theme';
import { Button, ButtonRow, TextField } from '@/ui';
import { dayName, dayOf } from './days';
import { movedWhen, whenAt, type When } from './when';

interface WhenFieldProps {
  label: string;
  when: When;
  onChange: (when: When) => void;
}

/** A day and a time. The buttons spare a caregiver with one free hand the keyboard. */
export function WhenField({ label, when, onChange }: WhenFieldProps) {
  const { device } = useServices();
  const theme = useTheme();
  const offsetAt = device.utcOffsetMinsAt;
  const today = dayOf(device.nowMs(), offsetAt);
  const move = (minutes: number) => onChange(movedWhen(when, minutes, offsetAt));
  const moveDay = (days: number) => onChange({ ...when, day_number: when.day_number + days });

  return (
    <View style={styles.field}>
      <TextField
        label={label}
        value={when.time_text}
        autoCorrect={false}
        selectTextOnFocus
        onChangeText={(time_text) => onChange({ ...when, time_text })}
      />
      <ButtonRow>
        <Button label="−5 min" tone="plain" onPress={() => move(-5)} />
        <Button label="+5 min" tone="plain" onPress={() => move(5)} />
        <Button
          label="Now"
          tone="plain"
          onPress={() => onChange(whenAt(device.nowMs(), offsetAt))}
        />
      </ButtonRow>
      <ButtonRow>
        <Button label="−1 day" tone="plain" onPress={() => moveDay(-1)} />
        <Text style={[styles.day, { color: theme.text }]}>{dayName(when.day_number, today)}</Text>
        <Button
          label="+1 day"
          tone="plain"
          is_disabled={when.day_number >= today}
          onPress={() => moveDay(1)}
        />
      </ButtonRow>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  day: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
});
