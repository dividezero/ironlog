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
  let remaining = (totalG - barG) / 2;
  if (remaining < 0) return null;
  const plates: number[] = [];
  for (const plate of [...plateSizesG].sort((a, b) => b - a)) {
    while (remaining >= plate) {
      plates.push(plate);
      remaining -= plate;
    }
  }
  return remaining === 0 ? plates : null;
}
