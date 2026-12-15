/**
 * Optional accessory exercises (lat pulldowns, curls...) added after the main lifts.
 * They are logged like the main lifts but never change the 5x5 progression.
 */

/** Offered when nothing has been logged yet. */
export const SUGGESTED_ACCESSORIES: readonly string[] = [
  'Lat pulldown',
  'Shoulder press',
  'Pull-up',
  'Dips',
  'Bicep curl',
  'Tricep pushdown',
  'Face pull',
  'Leg press',
];

export const DEFAULT_ACCESSORY = { sets: 3, reps: 10 };
export const ACCESSORY_REST_S = 90;

/** Tidies a typed exercise name: trims, collapses spaces, capitalises the first letter. Empty if nothing usable. */
export function cleanAccessoryName(raw: string): string {
  const s = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
