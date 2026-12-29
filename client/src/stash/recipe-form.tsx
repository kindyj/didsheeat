import { MOST_FORMULA_SCOOPS, type FortifiedRecipe } from '@didsheeat/shared';
import { useState } from 'react';

import { changedWords, nextChangeMs } from '@/entries';
import { readAmount } from '@/feedings';
import { useChoice, useServices } from '@/services';
import { Button, Paragraph, Problem, ShownError, TextField, useSend } from '@/ui';
import { readNumber, UNIT_NAMES, volumeNumber } from '@/units';

/** How much formula goes with how much breast milk. `read` is the recipe as it was last read. */
export function RecipeForm({ recipe: read }: { recipe: FortifiedRecipe }) {
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const { is_sending, problem, send } = useSend();
  const [saved, setSaved] = useState<FortifiedRecipe>();
  const [typed_milk, setTypedMilk] = useState<string>();
  const [typed_scoops, setTypedScoops] = useState<string>();

  // What was just saved, until it or a newer change has been read.
  const recipe = saved && (saved.updated_at_ms ?? 0) > (read.updated_at_ms ?? 0) ? saved : read;
  const milk = typed_milk ?? volumeNumber(recipe.milk_volume_ml, units);
  const scoops = typed_scoops ?? String(recipe.formula_scoops);
  const has_typed = typed_milk !== undefined || typed_scoops !== undefined;

  const submit = () =>
    send(async () => {
      const updated_at_ms = nextChangeMs(device.nowMs(), {
        updated_at_ms: recipe.updated_at_ms ?? 0,
      });
      const kept = await api.saveFortifiedRecipe({
        milk_volume_ml: readAmount(milk, units, 'the breast milk'),
        formula_scoops: readScoops(scoops),
        updated_at_ms,
      });
      if (kept.updated_at_ms !== updated_at_ms) throw new ShownError(changedWords('recipe'));
      setSaved(kept);
      setTypedMilk(undefined);
      setTypedScoops(undefined);
    });

  return (
    <>
      <TextField
        label="Breast milk"
        unit={UNIT_NAMES[units]}
        value={milk}
        inputMode="decimal"
        editable={!is_sending}
        onChangeText={setTypedMilk}
      />
      <TextField
        label="Scoops of formula"
        value={scoops}
        inputMode="numeric"
        editable={!is_sending}
        onChangeText={setTypedScoops}
      />
      <Problem words={problem} />
      {saved && !has_typed && <Paragraph>Saved.</Paragraph>}
      <Button label="Save recipe" is_disabled={is_sending} onPress={() => void submit()} />
    </>
  );
}

function readScoops(typed: string): number {
  const scoops = readNumber(typed);
  if (scoops !== undefined && Number.isInteger(scoops)) {
    if (scoops >= 1 && scoops <= MOST_FORMULA_SCOOPS) return scoops;
  }
  throw new ShownError(`Enter a whole number of scoops, from 1 to ${MOST_FORMULA_SCOOPS}.`);
}
