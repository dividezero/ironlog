import { DEFAULT_EXERCISES } from '../program';
import { cycleSet, progress } from '../progression';

const squat = DEFAULT_EXERCISES.find((e) => e.id === 'squat')!;
const deadlift = DEFAULT_EXERCISES.find((e) => e.id === 'deadlift')!;
const STEP = 2500;

describe('progress', () => {
  it('adds the increment when every set hits full reps', () => {
    const r = progress(squat, { workingWeightG: 100000, missStreak: 1 }, [5, 5, 5, 5, 5], 100000, STEP);
    expect(r).toEqual({ outcome: 'success', next: { workingWeightG: 102500, missStreak: 0 } });
  });

  it('uses the larger deadlift increment and its single set', () => {
    const r = progress(deadlift, { workingWeightG: 120000, missStreak: 0 }, [5], 120000, STEP);
    expect(r.next.workingWeightG).toBe(125000);
  });

  it('keeps the weight and counts a miss when a set is short', () => {
    const r = progress(squat, { workingWeightG: 100000, missStreak: 0 }, [5, 5, 5, 4, 5], 100000, STEP);
    expect(r).toEqual({ outcome: 'miss', next: { workingWeightG: 100000, missStreak: 1 } });
  });

  it('treats an untapped set as a miss', () => {
    const r = progress(squat, { workingWeightG: 100000, missStreak: 0 }, [5, 5, 5, 5, null], 100000, STEP);
    expect(r.outcome).toBe('miss');
  });

  it('deloads 10% rounded down to a loadable step on the third miss', () => {
    const r = progress(squat, { workingWeightG: 102500, missStreak: 2 }, [5, 5, 3, 3, 2], 102500, STEP);
    // 102.5 kg * 0.9 = 92.25 kg, rounded down to the 2.5 kg step = 90 kg.
    expect(r).toEqual({ outcome: 'deload', next: { workingWeightG: 90000, missStreak: 0 } });
  });

  it('progresses from the weight actually used today', () => {
    const r = progress(squat, { workingWeightG: 100000, missStreak: 0 }, [5, 5, 5, 5, 5], 95000, STEP);
    expect(r.next.workingWeightG).toBe(97500);
  });
});

describe('cycleSet', () => {
  it('cycles not done -> 5 -> 4 ... 0 -> not done', () => {
    const seen = [];
    let s: number | null = null;
    for (let i = 0; i < 7; i++) {
      s = cycleSet(s, 5);
      seen.push(s);
    }
    expect(seen).toEqual([5, 4, 3, 2, 1, 0, null]);
  });
});
