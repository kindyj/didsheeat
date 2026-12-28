import { WEEKDAYS } from '@didsheeat/shared';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useServices } from '@/services';
import { Button, CheckRow, ChoiceRow, Paragraph, Problem, QuietText, Sheet, TextField } from '@/ui';
import type { ScheduleDraft } from './schedule-draft';
import { WEEKDAY_NAMES } from './schedule-words';

const WEEKDAY_CHOICES = WEEKDAYS.map((value) => ({ value, label: WEEKDAY_NAMES[value] }));

export interface PartSheetProps {
  draft: ScheduleDraft;
  is_open: boolean;
  /** Takes what was chosen. */
  onChange: (change: Partial<ScheduleDraft>) => void;
  onClose: () => void;
}

interface ChangingSheetProps {
  title: string;
  is_open: boolean;
  /** Takes what is in the sheet and closes it, or says why it cannot. */
  onDone: () => void;
  problem: string | undefined;
  /** Closes the sheet and changes nothing. */
  onLeave: () => void;
  children: ReactNode;
}

/** A sheet that Done, Escape and a press beside it all close, keeping what was changed. */
function ChangingSheet(props: ChangingSheetProps) {
  const { title, is_open, onDone, problem, onLeave, children } = props;
  return (
    <Sheet title={title} is_open={is_open} close_label="Done" onClose={onDone}>
      <View style={styles.sheet}>
        {children}
        <Problem words={problem} />
        {problem && <Button label="Leave it as it was" tone="plain" onPress={onLeave} />}
      </View>
    </Sheet>
  );
}

export interface NumberSheetProps extends PartSheetProps {
  title: string;
  label: string;
  hint: string;
  unit?: string;
  first_text: string;
  /** The change that the text typed at an instant stands for, or nothing when it is not right. */
  read: (text: string, typed_at_ms: number) => Partial<ScheduleDraft> | undefined;
  /** What to say when it is not right. */
  problem_words: string;
  /** What the number makes of the schedule, shown as it is typed. */
  describe?: (changed: ScheduleDraft) => string | undefined;
  /** Small words at the end. */
  note?: string;
}

export function NumberSheet(props: NumberSheetProps) {
  const { draft, title, label, hint, unit, first_text, read, problem_words, describe, note } =
    props;
  const { is_open, onChange, onClose } = props;
  const { device } = useServices();
  // Nothing until something is typed: the same number typed again is right at a new instant.
  const [typed, setTyped] = useState<{ text: string; at_ms: number }>();
  const [has_problem, setHasProblem] = useState(false);

  const { text: shown_text, at_ms } = typed ?? { text: first_text, at_ms: draft.set_at_ms };
  const change = read(shown_text, at_ms);
  const outcome = change && describe?.({ ...draft, ...change });

  function finish() {
    if (!typed) return onClose();
    // What was empty and is empty again was not changed.
    if (!change) return typed.text === first_text ? onClose() : setHasProblem(true);
    onChange(change);
    onClose();
  }

  return (
    <ChangingSheet
      title={title}
      is_open={is_open}
      onDone={finish}
      problem={has_problem ? problem_words : undefined}
      onLeave={onClose}
    >
      <TextField
        label={label}
        hint={hint}
        unit={unit}
        value={shown_text}
        inputMode={unit ? 'decimal' : 'numeric'}
        onChangeText={(text) => {
          setTyped({ text, at_ms: device.nowMs() });
          setHasProblem(false);
        }}
        // A refusal leaves the caregiver in the field.
        blurOnSubmit={false}
        onSubmitEditing={finish}
      />
      {outcome && <Paragraph>{outcome}</Paragraph>}
      {note && <QuietText>{note}</QuietText>}
    </ChangingSheet>
  );
}

export function DaysSheet({ draft, is_open, onChange, onClose }: PartSheetProps) {
  const [step_weekdays, setStepWeekdays] = useState(draft.step_weekdays);
  const [has_problem, setHasProblem] = useState(false);

  function finish() {
    const had_none = draft.step_weekdays.length === 0;
    if (step_weekdays.length === 0) return had_none ? onClose() : setHasProblem(true);
    onChange({ step_weekdays });
    onClose();
  }

  return (
    <ChangingSheet
      title="Days it goes up"
      is_open={is_open}
      onDone={finish}
      problem={has_problem ? 'Choose the days it goes up.' : undefined}
      onLeave={onClose}
    >
      <CheckRow
        label="It goes up on"
        choices={WEEKDAY_CHOICES}
        values={step_weekdays}
        onChange={(weekdays) => {
          setStepWeekdays(weekdays);
          setHasProblem(false);
        }}
      />
      <QuietText>Every week. The first time is the next of these days after today.</QuietText>
    </ChangingSheet>
  );
}

export function PauseSheet({ draft, is_open, onChange, onClose }: PartSheetProps) {
  const [is_paused, setIsPaused] = useState(draft.is_paused);

  function finish() {
    onChange({ is_paused });
    onClose();
  }

  return (
    <ChangingSheet
      title="Going up or paused"
      is_open={is_open}
      onDone={finish}
      problem={undefined}
      onLeave={onClose}
    >
      <ChoiceRow
        label="Is it going up now?"
        choices={[
          { value: 'going_up', label: 'Yes, going up' },
          { value: 'paused', label: 'No, paused' },
        ]}
        value={is_paused ? 'paused' : 'going_up'}
        onChoose={(state) => setIsPaused(state === 'paused')}
      />
      <QuietText>While paused, each bottle stays the same.</QuietText>
    </ChangingSheet>
  );
}

const styles = StyleSheet.create({ sheet: { gap: 12 } });
