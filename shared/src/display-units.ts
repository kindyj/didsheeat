const GRAMS_PER_OUNCE = 28.349523125;
const ML_PER_FLUID_OUNCE = 29.5735295625;
const OUNCES_PER_POUND = 16;

/** To a tenth of an ounce. It is rounded before it is split, so the ounces never read 16. */
export function poundsAndOuncesFromGrams(weight_grams: number): { pounds: number; ounces: number } {
  const tenths = Math.round((weight_grams / GRAMS_PER_OUNCE) * 10);
  const tenths_per_pound = OUNCES_PER_POUND * 10;
  return {
    pounds: Math.floor(tenths / tenths_per_pound),
    ounces: (tenths % tenths_per_pound) / 10,
  };
}

/** US fluid ounces, to a tenth. */
export function fluidOuncesFromMl(volume_ml: number): number {
  return Math.round((volume_ml / ML_PER_FLUID_OUNCE) * 10) / 10;
}
