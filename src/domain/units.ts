export type Unit = 'kg' | 'lb';

const GRAMS_PER_LB = 453.59237;

export function toDisplay(grams: number, unit: Unit): number {
  const value = unit === 'kg' ? grams / 1000 : grams / GRAMS_PER_LB;
  return Math.round(value * 100) / 100;
}

export function fromDisplay(value: number, unit: Unit): number {
  return Math.round(unit === 'kg' ? value * 1000 : value * GRAMS_PER_LB);
}

// Pound weights don't convert to whole grams, so allow a few grams of rounding slack.
const SLACK_G = 3;
// Nobody loads more than this per side; keeps the search bounded with tiny custom plates.
const MAX_SIDE_G = 400000;

/**
 * Every weight one side of the bar can hold with the given plate sizes (any number of each),
 * up to `limitG`, mapped to the plates that make it: fewest plates, heaviest first.
 */
function loadsPerSide(limitG: number, plateSizesG: readonly number[]): Map<number, number[]> {
  const sizes = [...new Set(plateSizesG.map(Math.round).filter((p) => p > 0))].sort((a, b) => b - a);
  const best = new Map<number, number[]>([[0, []]]);
  const limit = Math.min(limitG, MAX_SIDE_G);
  // Breadth-first by plate count, so the first combination found for a weight uses the fewest plates.
  let frontier = [0];
  while (frontier.length) {
    const next: number[] = [];
    for (const sum of frontier) {
      for (const plate of sizes) {
        const total = sum + plate;
        if (total > limit + SLACK_G || best.has(total)) continue;
        best.set(total, [...best.get(sum)!, plate].sort((a, b) => b - a));
        next.push(total);
      }
    }
    frontier = next;
  }
  return best;
}

/**
 * Plates for one side of the bar, heaviest first, using as few plates as possible.
 * Returns null if the weight can't be made exactly with the given plates.
 */
export function platesPerSide(totalG: number, barG: number, plateSizesG: readonly number[]): number[] | null {
  const side = (totalG - barG) / 2;
  if (side < -SLACK_G) return null;
  if (side <= SLACK_G) return [];
  for (const [sum, plates] of loadsPerSide(side, plateSizesG)) {
    if (Math.abs(sum - side) <= SLACK_G) return plates;
  }
  return null;
}

/**
 * The closest total weight that can be loaded with these plates.
 * 'down' and 'up' pick the nearest loadable weight at or below / at or above;
 * 'nearest' picks whichever is closer, preferring the lighter one on a tie.
 * Weights at or below the bar give the bar.
 */
export function roundToLoadable(
  totalG: number,
  barG: number,
  plateSizesG: readonly number[],
  dir: 'down' | 'up' | 'nearest',
): number {
  const side = (totalG - barG) / 2;
  if (side <= SLACK_G) return barG;
  const maxPlate = Math.max(0, ...plateSizesG);
  let below = 0;
  let above = Infinity;
  for (const sum of loadsPerSide(side + maxPlate, plateSizesG).keys()) {
    if (Math.abs(sum - side) <= SLACK_G) return totalG;
    if (sum < side && sum > below) below = sum;
    if (sum > side && sum < above) above = sum;
  }
  const down = barG + 2 * below;
  // Past the search limit (or no plates at all) there is nothing heavier to offer.
  if (above === Infinity) return down;
  const up = barG + 2 * above;
  if (dir === 'down') return down;
  if (dir === 'up') return up;
  return up - totalG < totalG - down ? up : down;
}

/** Plate sizes offered as toggles in Settings, heaviest first, in grams. */
export const STANDARD_PLATES: Record<Unit, number[]> = {
  kg: [25000, 20000, 15000, 10000, 5000, 2500, 2000, 1250, 1000, 500],
  lb: [20412, 15876, 11340, 4536, 2268, 1134, 567],
};

/** Default bar and plate set per unit, in grams. */
export const DEFAULT_GEAR: Record<Unit, { barG: number; platesG: number[] }> = {
  kg: { barG: 20000, platesG: [25000, 20000, 15000, 10000, 5000, 2500, 1250] },
  lb: { barG: 20412, platesG: [20412, 15876, 11340, 4536, 2268, 1134] },
};

/** Formats grams for display, e.g. "102.5 kg". */
export function formatWeight(grams: number, unit: Unit): string {
  return `${toDisplay(grams, unit)} ${unit}`;
}
