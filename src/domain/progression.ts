import type { ExerciseConfig } from './program';

export interface LiftState {
  workingWeightG: number;
  missStreak: number;
}

/** Reps done per working set; null means the set was never tapped. */
export type SetResult = number | null;

export type Outcome = 'success' | 'miss' | 'deload';

export interface ProgressionResult {
  outcome: Outcome;
  next: LiftState;
}

/**
 * Works out the next session's weight for one lift.
 * `weightUsedG` is the weight lifted today (it may differ from the planned one after a long-press change).
 * `toLoadable` rounds a weight to one the lifter's plates can make. Increases round up (so the lift
 * still goes up when the increment is smaller than the plates allow) and deloads round down.
 */
export function progress(
  config: ExerciseConfig,
  state: LiftState,
  sets: readonly SetResult[],
  weightUsedG: number,
  toLoadable: (weightG: number, dir: 'up' | 'down') => number,
): ProgressionResult {
  const success = sets.length >= config.sets && sets.slice(0, config.sets).every((r) => r !== null && r >= config.reps);

  if (success) {
    const next = config.incrementG > 0 ? toLoadable(weightUsedG + config.incrementG, 'up') : weightUsedG;
    return { outcome: 'success', next: { workingWeightG: next, missStreak: 0 } };
  }

  const missStreak = state.missStreak + 1;
  if (missStreak >= config.missesBeforeDeload) {
    const reduced = weightUsedG * (1 - config.deloadPct);
    return { outcome: 'deload', next: { workingWeightG: Math.max(toLoadable(reduced, 'down'), 0), missStreak: 0 } };
  }

  return { outcome: 'miss', next: { workingWeightG: weightUsedG, missStreak } };
}

/** One tap on a set chip: not done -> full reps -> one fewer each tap -> 0 -> not done. */
export function cycleSet(current: SetResult, targetReps: number): SetResult {
  if (current === null) return targetReps;
  if (current === 0) return null;
  return current - 1;
}
