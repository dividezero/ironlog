export type Unit = 'kg' | 'lb';

const GRAMS_PER_LB = 453.59237;

export function toDisplay(grams: number, unit: Unit): number {
  const value = unit === 'kg' ? grams / 1000 : grams / GRAMS_PER_LB;
  return Math.round(value * 100) / 100;
}

export function fromDisplay(value: number, unit: Unit): number {
  return Math.round(unit === 'kg' ? value * 1000 : value * GRAMS_PER_LB);
}

/**
 * Plates for one side of the bar, heaviest first, using a greedy fill.
 * Returns null if the weight can't be made exactly with the given plates.
 */
export function platesPerSide(totalG: number, barG: number, plateSizesG: readonly number[]): number[] | null {
  // Pound weights don't convert to whole grams, so allow a few grams of rounding slack.
  const SLACK_G = 3;
  let remaining = (totalG - barG) / 2;
  if (remaining < -SLACK_G) return null;
  const plates: number[] = [];
  for (const plate of [...plateSizesG].sort((a, b) => b - a)) {
    while (remaining >= plate - SLACK_G) {
      plates.push(plate);
      remaining -= plate;
    }
  }
  return Math.abs(remaining) <= SLACK_G ? plates : null;
}

/** Default bar and plate set per unit, in grams. */
export const DEFAULT_GEAR: Record<Unit, { barG: number; platesG: number[] }> = {
  kg: { barG: 20000, platesG: [25000, 20000, 15000, 10000, 5000, 2500, 1250] },
  lb: { barG: 20412, platesG: [20412, 15876, 11340, 4536, 2268, 1134] },
};

/** Formats grams for display, e.g. "102.5 kg". */
export function formatWeight(grams: number, unit: Unit): string {
  return `${toDisplay(grams, unit)} ${unit}`;
}
