import { readDifference, weightText, type DisplayUnits } from '@/units';
import { ChoiceRow, Paragraph, TextField } from '@/ui';
import type { Weighing } from './weighing';

const WAYS = [
  { value: 'direct', label: 'Direct' },
  { value: 'subtractive', label: 'Subtractive' },
] as const;

const WEIGHT_FIELDS = {
  us: [
    { name: 'pounds', label: 'Pounds' },
    { name: 'ounces', label: 'Ounces' },
  ],
  metric: [{ name: 'kilograms', label: 'Weight in kg' }],
} as const;

const READING_FIELDS = [
  { name: 'together', label: 'Person holding the baby' },
  { name: 'alone', label: 'The same person alone' },
] as const;

const READING_UNITS = { us: 'lb', metric: 'kg' };

interface WeighingFieldsProps {
  weighing: Weighing;
  units: DisplayUnits;
  onChange: (weighing: Weighing) => void;
}

/** The two ways to enter a weight, and the fields of the one chosen. */
export function WeighingFields({ weighing, units, onChange }: WeighingFieldsProps) {
  const { way, weight, readings } = weighing;
  return (
    <>
      <ChoiceRow
        label="How the baby is weighed"
        choices={WAYS}
        value={way}
        onChoose={(chosen) => onChange({ ...weighing, way: chosen })}
      />
      {way === 'direct' &&
        WEIGHT_FIELDS[units].map(({ name, label }) => (
          <TextField
            key={name}
            label={label}
            value={weight[name]}
            inputMode="decimal"
            onChangeText={(text) => onChange({ ...weighing, weight: { ...weight, [name]: text } })}
          />
        ))}
      {way === 'subtractive' && (
        <>
          <Paragraph>
            Weigh somebody holding the baby, then the same person alone. The baby’s weight is the
            difference.
          </Paragraph>
          {READING_FIELDS.map(({ name, label }) => (
            <TextField
              key={name}
              label={`${label}, in ${READING_UNITS[units]}`}
              value={readings[name]}
              inputMode="decimal"
              onChangeText={(text) =>
                onChange({ ...weighing, readings: { ...readings, [name]: text } })
              }
            />
          ))}
          <Difference weight_grams={readDifference(readings, units)} units={units} />
        </>
      )}
    </>
  );
}

function Difference({
  weight_grams,
  units,
}: {
  weight_grams: number | undefined;
  units: DisplayUnits;
}) {
  if (weight_grams === undefined) return null;
  return <Paragraph>{`The baby weighs ${weightText(weight_grams, units)}.`}</Paragraph>;
}
