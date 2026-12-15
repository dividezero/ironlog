import { workoutShareText } from '../shareText';

describe('workoutShareText', () => {
  it('summarises a workout for Slack', () => {
    const text = workoutShareText(
      {
        templateId: 'A',
        startedAt: '2026-12-08T10:00:00.000Z',
        finishedAt: '2026-12-08T10:52:00.000Z',
        note: 'Felt strong',
        lifts: [
          { name: 'Squat', weightG: 100000, targetReps: 5, reps: [5, 5, 5, 5, 5], outcome: 'success', nextWeightG: 102500 },
          { name: 'Bench press', weightG: 70000, targetReps: 5, reps: [5, 5, 5, 4, 3], outcome: 'miss', nextWeightG: 70000 },
          { name: 'Barbell row', weightG: 60000, targetReps: 5, reps: [5, 5, 5, 5, null], outcome: 'deload', nextWeightG: 52500 },
        ],
      },
      'kg',
      'en-GB',
    );
    expect(text.split('\n')).toEqual([
      '*Workout A* · Tue 8 Dec',
      '✅ Squat: 100 kg, 5×5 → next 102.5 kg',
      '❌ Bench press: 70 kg, 5/5/5/4/3',
      '❌ Barbell row: 60 kg, 5/5/5/5/0 → deload to 52.5 kg',
      '52 min · 5,240 kg lifted',
      '“Felt strong”',
      'Logged with Ironlog 🏋️',
    ]);
  });

  it('works in pounds without a finish time or note', () => {
    const text = workoutShareText(
      {
        templateId: 'B',
        startedAt: '2026-12-10T10:00:00.000Z',
        finishedAt: null,
        note: null,
        lifts: [{ name: 'Deadlift', weightG: 102058, targetReps: 5, reps: [5], outcome: null, nextWeightG: null }],
      },
      'lb',
      'en-US',
    );
    expect(text).toContain('✅ Deadlift: 225 lb, 1×5');
    expect(text).toContain('1,125 lb lifted');
    expect(text).not.toContain('min ·');
  });

  it('lists extra exercises after the main lifts and counts them in the total', () => {
    const text = workoutShareText(
      {
        templateId: 'A',
        startedAt: '2026-12-08T10:00:00.000Z',
        finishedAt: null,
        note: null,
        lifts: [{ name: 'Squat', weightG: 100000, targetReps: 5, reps: [5, 5, 5, 5, 5], outcome: 'success', nextWeightG: 102500 }],
        extras: [
          { name: 'Lat pulldown', weightG: 50000, targetReps: 10, reps: [10, 10, 10] },
          { name: 'Dips', weightG: 0, targetReps: 10, reps: [10, 8, null] },
          { name: 'Face pull', weightG: 10000, targetReps: 15, reps: [null, null] },
        ],
      },
      'kg',
      'en-GB',
    );
    expect(text.split('\n').slice(1, 6)).toEqual([
      '✅ Squat: 100 kg, 5×5 → next 102.5 kg',
      '➕ Lat pulldown: 50 kg, 3×10',
      '➕ Dips: bodyweight, 10/8',
      '➕ Face pull: 10 kg, skipped',
      '4,000 kg lifted',
    ]);
  });
});
