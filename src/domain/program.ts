/** The default two-workout 5x5 program. All weights are integers in grams. */

export type ExerciseId = 'squat' | 'bench' | 'row' | 'ohp' | 'deadlift';
export type TemplateId = 'A' | 'B';

export interface ExerciseConfig {
  id: ExerciseId;
  name: string;
  sets: number;
  reps: number;
  /** Weight added after a successful session, in grams. */
  incrementG: number;
  /** Fraction removed on deload, for example 0.1 for 10%. */
  deloadPct: number;
  /** Consecutive missed sessions that trigger a deload. */
  missesBeforeDeload: number;
  restSuccessS: number;
  restFailS: number;
}

const base = { sets: 5, reps: 5, incrementG: 2500, deloadPct: 0.1, missesBeforeDeload: 3, restSuccessS: 180, restFailS: 300 };

export const DEFAULT_EXERCISES: readonly ExerciseConfig[] = [
  { ...base, id: 'squat', name: 'Squat' },
  { ...base, id: 'bench', name: 'Bench press' },
  { ...base, id: 'row', name: 'Barbell row' },
  { ...base, id: 'ohp', name: 'Overhead press' },
  { ...base, id: 'deadlift', name: 'Deadlift', sets: 1, incrementG: 5000 },
];

export const TEMPLATES: Record<TemplateId, readonly ExerciseId[]> = {
  A: ['squat', 'bench', 'row'],
  B: ['squat', 'ohp', 'deadlift'],
};

export function nextTemplate(current: TemplateId): TemplateId {
  return current === 'A' ? 'B' : 'A';
}
