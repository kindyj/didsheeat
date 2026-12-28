import { feedingAmountOn, WEEKDAYS, type FeedingSchedule } from '@didsheeat/shared';
import { useState } from 'react';

import { dayOf } from '@/days';
import { changedWords, nextChangeMs } from '@/entries';
import { useChoice, useServices } from '@/services';
import { readNumber, UNIT_NAMES, volumeNumber } from '@/units';
import {
  Button,
  CheckRow,
  ChoiceRow,
  Paragraph,
  Problem,
  ShownError,
  TextField,
  useSend,
} from '@/ui';
import { readAmount } from './read-amount';
import { WEEKDAY_NAMES } from './schedule-words';

const WEEKDAY_CHOICES = WEEKDAYS.map((value) => ({ value, label: WEEKDAY_NAMES[value] }));

const FIRST_FEEDINGS = 8;
const MOST_FEEDINGS = 24;

function isFeedingsPerDay(count: number | undefined): count is number {
  return count !== undefined && Number.isInteger(count) && count >= 1 && count <= MOST_FEEDINGS;
}

interface ScheduleFormProps {
  baby_id: string;
  /** The schedule to change. Without one the baby gets its first. */
  schedule: FeedingSchedule | undefined;
  onSaved: () => void;
}

export function ScheduleForm({ baby_id, schedule, onSaved }: ScheduleFormProps) {
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, send } = useSend();
  // The screen reads again while it is open. What is being changed is what was there at first.
  const [original] = useState(schedule);

  // With the instant it was right at. A form saved after midnight must not lose that day's step.
  const [amount, setAmount] = useState(() => {
    const at_ms = device.nowMs();
    const today = dayOf(at_ms, device.utcOffsetMinsAt);
    const text = original ? volumeNumber(feedingAmountOn(original, today), units) : '';
    return { text, at_ms };
  });
  const [step, setStep] = useState(original ? volumeNumber(original.step_volume_ml, units) : '');
  const [step_weekdays, setStepWeekdays] = useState(original?.step_weekdays ?? []);
  const [maximum, setMaximum] = useState(
    original?.maximum_volume_ml ? volumeNumber(original.maximum_volume_ml, units) : '',
  );
  const [is_paused, setIsPaused] = useState(original?.is_paused ?? false);
  const [feedings, setFeedings] = useState(String(original?.feedings_per_day ?? FIRST_FEEDINGS));

  const submit = () =>
    send(async () => {
      const volume_ml = readAmount(amount.text, units, 'the feeding amount');
      const step_volume_ml = readAmount(step, units, 'how much it goes up');
      if (step_weekdays.length === 0) throw new ShownError('Choose the days it goes up.');
      const maximum_volume_ml = maximum.trim() ? readAmount(maximum, units, 'the maximum') : null;
      if (maximum_volume_ml !== null && maximum_volume_ml < volume_ml) {
        throw new ShownError('The maximum is less than the feeding amount.');
      }
      const feedings_per_day = readNumber(feedings);
      if (!isFeedingsPerDay(feedings_per_day)) {
        throw new ShownError(
          `Enter the feedings per day as a whole number, up to ${MOST_FEEDINGS}.`,
        );
      }
      const updated_at_ms = nextChangeMs(device.nowMs(), original);
      const kept = await api.saveFeedingSchedule(baby_id, {
        ...{ volume_ml, step_volume_ml, step_weekdays, maximum_volume_ml, is_paused },
        feedings_per_day,
        set_at_ms: amount.at_ms,
        utc_offset_mins: device.utcOffsetMinsAt(amount.at_ms),
        updated_at_ms,
      });
      if (kept.updated_at_ms !== updated_at_ms) {
        throw new ShownError(changedWords('feeding schedule'));
      }
      onSaved();
    });

  return (
    <>
      <TextField
        label={`Feeding amount today in ${UNIT_NAMES[units]}`}
        value={amount.text}
        inputMode="decimal"
        onChangeText={(text) => setAmount({ text, at_ms: device.nowMs() })}
      />
      <TextField
        label={`Goes up by, in ${UNIT_NAMES[units]}`}
        value={step}
        inputMode="decimal"
        onChangeText={setStep}
      />
      <CheckRow
        label="On these days"
        choices={WEEKDAY_CHOICES}
        values={step_weekdays}
        onChange={setStepWeekdays}
      />
      <TextField
        label={`Maximum in ${UNIT_NAMES[units]} (optional)`}
        value={maximum}
        inputMode="decimal"
        onChangeText={setMaximum}
      />
      <TextField
        label="Feedings per day"
        value={feedings}
        inputMode="numeric"
        onChangeText={setFeedings}
      />
      <ChoiceRow
        label="Schedule"
        choices={[
          { value: 'running', label: 'Running' },
          { value: 'paused', label: 'Paused' },
        ]}
        value={is_paused ? 'paused' : 'running'}
        onChoose={(state) => setIsPaused(state === 'paused')}
      />
      <Paragraph>Today’s amount stays as entered. It goes up from the next chosen day.</Paragraph>
      <Paragraph>
        The next bottle on the home screen is the share of the day’s feedings for the time since the
        last feeding.
      </Paragraph>
      <Problem words={problem} />
      <Button label="Save schedule" is_disabled={is_sending} onPress={() => void submit()} />
    </>
  );
}
