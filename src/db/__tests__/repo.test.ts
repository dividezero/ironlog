/**
 * @jest-environment node
 */
import { migrate } from '../migrate';
import * as repo from '../repo';
import { memoryDb } from '../../test/nodeDb';

let counter = 0;
const newId = () => `id-${++counter}`;
let minute = 0;
const now = () => new Date(Date.UTC(2026, 11, 1, 10, minute++)).toISOString();

async function freshDb() {
  const db = memoryDb();
  await migrate(db);
  await repo.completeSetup(db, 'kg', { squat: 60000, bench: 40000, row: 40000, ohp: 30000, deadlift: 80000 }, now());
  return db;
}

async function doWorkout(db: Awaited<ReturnType<typeof freshDb>>, repsFor: (exerciseId: string, setIndex: number) => number | null) {
  const id = await repo.startSession(db, newId, now());
  const s = (await repo.getSession(db, id))!;
  for (const lift of s.lifts) {
    for (const set of lift.sets) await repo.setReps(db, set.id, repsFor(lift.exercise.id, set.index), now());
  }
  return { id, summary: await repo.finishSession(db, id, now()) };
}

describe('data layer', () => {
  it('migrates idempotently and seeds five lifts', async () => {
    const db = memoryDb();
    await migrate(db);
    await migrate(db);
    expect((await repo.getExercises(db)).map((e) => e.id)).toEqual(['squat', 'bench', 'row', 'ohp', 'deadlift']);
    expect((await repo.getSettings(db)).setupDone).toBe(false);
  });

  it('starts workout A with today\'s weights and 5 sets per lift', async () => {
    const db = await freshDb();
    const id = await repo.startSession(db, newId, now());
    const s = (await repo.getSession(db, id))!;
    expect(s.templateId).toBe('A');
    expect(s.lifts.map((l) => [l.exercise.id, l.weightG, l.sets.length])).toEqual([
      ['squat', 60000, 5],
      ['bench', 40000, 5],
      ['row', 40000, 5],
    ]);
    // Starting again resumes the same active session.
    expect(await repo.startSession(db, newId, now())).toBe(id);
  });

  it('progresses on finish and alternates A and B', async () => {
    const db = await freshDb();
    const { summary } = await doWorkout(db, (ex, i) => (ex === 'bench' && i === 4 ? 3 : 5));
    expect(summary.map((s) => [s.exerciseId, s.outcome, s.nextWeightG])).toEqual([
      ['squat', 'success', 62500],
      ['bench', 'miss', 40000],
      ['row', 'success', 42500],
    ]);
    const next = await repo.startSession(db, newId, now());
    const b = (await repo.getSession(db, next))!;
    expect(b.templateId).toBe('B');
    expect(b.lifts.map((l) => [l.exercise.id, l.weightG, l.sets.length])).toEqual([
      ['squat', 62500, 5],
      ['ohp', 30000, 5],
      ['deadlift', 80000, 1],
    ]);
  });

  it('saves the gym\'s plates, rounds unloadable next weights down and progresses with them', async () => {
    const db = memoryDb();
    await migrate(db);
    await repo.completeSetup(db, 'kg', { squat: 62500, bench: 40000, row: 40000, ohp: 30000, deadlift: 80000 }, now());
    const changes = await repo.setPlates(db, [20000, 15000, 10000, 5000, 2500], now());
    expect((await repo.getSettings(db)).platesG).toEqual([20000, 15000, 10000, 5000, 2500]);
    expect(changes.map((c) => [c.exerciseId, c.fromG, c.toG])).toEqual([['squat', 62500, 60000]]);
    await expect(repo.setPlates(db, [], now())).rejects.toThrow();

    const { summary } = await doWorkout(db, () => 5);
    // 2.5 kg increments can't be loaded without 1.25 kg plates, so each lift goes up 5 kg.
    expect(summary.map((s) => [s.exerciseId, s.nextWeightG])).toEqual([
      ['squat', 65000],
      ['bench', 45000],
      ['row', 45000],
    ]);
  });

  it('keeps taps saved across a reload of the session', async () => {
    const db = await freshDb();
    const id = await repo.startSession(db, newId, now());
    const s = (await repo.getSession(db, id))!;
    await repo.setReps(db, s.lifts[0].sets[0].id, 5, now());
    await repo.setReps(db, s.lifts[0].sets[1].id, 4, now());
    const again = (await repo.getSession(db, id))!;
    expect(again.lifts[0].sets.map((x) => x.repsDone)).toEqual([5, 4, null, null, null]);
  });

  it('uses a changed session weight for progression', async () => {
    const db = await freshDb();
    const id = await repo.startSession(db, newId, now());
    await repo.setSessionWeight(db, id, 'squat', 55000);
    const s = (await repo.getSession(db, id))!;
    for (const lift of s.lifts) for (const set of lift.sets) await repo.setReps(db, set.id, 5, now());
    const summary = await repo.finishSession(db, id, now());
    expect(summary[0]).toMatchObject({ exerciseId: 'squat', weightG: 55000, nextWeightG: 57500 });
  });

  it('re-runs progression when a past set is corrected', async () => {
    const db = await freshDb();
    const first = await doWorkout(db, () => 5); // squat 60 -> 62.5
    await doWorkout(db, () => 5); // squat 62.5 -> 65
    expect((await repo.getLiftStates(db)).squat.workingWeightG).toBe(65000);

    // Correct the first session: squat set 1 was actually 4 reps.
    const s1 = (await repo.getSession(db, first.id))!;
    await repo.editPastSet(db, s1.lifts[0].sets[0].id, 4, now());
    // First session is now a miss (stays 60); second session lifted 62.5 successfully -> 65 kg.
    expect((await repo.getSession(db, first.id))!.lifts[0].outcome).toBe('miss');
    expect((await repo.getLiftStates(db)).squat).toEqual({ workingWeightG: 65000, missStreak: 0 });
    expect((await repo.getLiftStates(db)).bench.workingWeightG).toBe(42500);
  });

  it('deloads after three misses in a row', async () => {
    const db = await freshDb();
    for (let i = 0; i < 3; i++) await doWorkout(db, (ex, set) => (ex === 'squat' && set === 0 ? 2 : 5));
    // 60 kg * 0.9 = 54 kg, rounded down to the 2.5 kg step = 52.5 kg.
    expect((await repo.getLiftStates(db)).squat).toEqual({ workingWeightG: 52500, missStreak: 0 });
  });

  it('discards an unfinished session', async () => {
    const db = await freshDb();
    const id = await repo.startSession(db, newId, now());
    await repo.discardSession(db, id);
    expect(await repo.getActiveSession(db)).toBeNull();
    expect(await repo.getSession(db, id)).toBeNull();
  });

  it('lists history newest first and builds the weight chart data', async () => {
    const db = await freshDb();
    await doWorkout(db, () => 5);
    await doWorkout(db, () => 5);
    const history = await repo.listHistory(db);
    expect(history.map((h) => h.templateId)).toEqual(['B', 'A']);
    expect(history[1].lifts.map((l) => l.name)).toEqual(['Squat', 'Bench press', 'Barbell row']);
    expect((await repo.weightHistory(db, 'squat')).map((p) => p.weightG)).toEqual([60000, 62500]);
  });

  it('round-trips a backup and rejects bad files', async () => {
    const db = await freshDb();
    await doWorkout(db, () => 5);
    const backup = await repo.exportBackup(db, now());
    const other = memoryDb();
    await migrate(other);
    await repo.importBackup(other, JSON.parse(JSON.stringify(backup)));
    expect(await repo.listHistory(other)).toEqual(await repo.listHistory(db));
    expect(await repo.getLiftStates(other)).toEqual(await repo.getLiftStates(db));
    await expect(repo.importBackup(other, { hello: 1 })).rejects.toThrow('not an Ironlog backup');
    expect((await repo.listHistory(other)).length).toBe(1);
  });

  it('exports CSV', async () => {
    const db = await freshDb();
    await doWorkout(db, () => 5);
    const csv = await repo.exportCsv(db, 'kg');
    expect(csv.split('\n')[0]).toBe('date,workout,exercise,set,target_reps,reps_done,weight_kg');
    expect(csv.split('\n').filter(Boolean)).toHaveLength(16);
  });

  describe('accessory exercises', () => {
    it('logs accessories alongside the main lifts without touching progression', async () => {
      const db = await freshDb();
      const id = await repo.startSession(db, newId, now());
      const entry = await repo.addAccessory(db, newId, id, { name: '  lat   pulldown ', sets: 3, reps: 10, weightG: 45000 }, now());
      await repo.addAccessory(db, newId, id, { name: 'Shoulder press', sets: 3, reps: 12, weightG: 15000 }, now());
      let s = (await repo.getSession(db, id))!;
      expect(s.accessories.map((a) => [a.name, a.weightG, a.targetReps, a.sets.length])).toEqual([
        ['Lat pulldown', 45000, 10, 3],
        ['Shoulder press', 15000, 12, 3],
      ]);
      await repo.setAccessoryReps(db, s.accessories[0].sets[0].id, 10, now());
      await repo.setAccessoryReps(db, s.accessories[0].sets[1].id, 8, now());
      await repo.setAccessoryWeight(db, entry, 50000);
      await repo.addAccessorySet(db, newId, entry);

      for (const lift of s.lifts) for (const set of lift.sets) await repo.setReps(db, set.id, 5, now());
      const summary = await repo.finishSession(db, id, now());
      expect(summary.map((x) => x.exerciseId)).toEqual(['squat', 'bench', 'row']);
      expect(summary.every((x) => x.outcome === 'success')).toBe(true);

      s = (await repo.getSession(db, id))!;
      expect(s.accessories[0]).toMatchObject({ weightG: 50000 });
      expect(s.accessories[0].sets.map((x) => x.repsDone)).toEqual([10, 8, null, null]);
      expect((await repo.listHistory(db))[0].accessories).toEqual(['Lat pulldown', 'Shoulder press']);
    });

    it('remembers accessories with their last weight, most recent first', async () => {
      const db = await freshDb();
      const first = await repo.startSession(db, newId, now());
      await repo.addAccessory(db, newId, first, { name: 'Bicep curl', sets: 3, reps: 10, weightG: 10000 }, now());
      await repo.addAccessory(db, newId, first, { name: 'Lat pulldown', sets: 3, reps: 10, weightG: 40000 }, now());
      await repo.finishSession(db, first, now());
      const second = await repo.startSession(db, newId, now());
      await repo.addAccessory(db, newId, second, { name: 'LAT PULLDOWN', sets: 4, reps: 8, weightG: 45000 }, now());

      const list = await repo.listAccessories(db);
      expect(list).toEqual([
        { name: 'Lat pulldown', last: { weightG: 45000, sets: 4, reps: 8 } },
        { name: 'Bicep curl', last: { weightG: 10000, sets: 3, reps: 10 } },
      ]);
      await expect(repo.addAccessory(db, newId, second, { name: '   ', sets: 3, reps: 10, weightG: 0 }, now())).rejects.toThrow('name');
    });

    it('removes an accessory from a session, and with a discarded session', async () => {
      const db = await freshDb();
      const id = await repo.startSession(db, newId, now());
      const entry = await repo.addAccessory(db, newId, id, { name: 'Dips', sets: 3, reps: 10, weightG: 0 }, now());
      await repo.removeAccessory(db, entry);
      expect((await repo.getSession(db, id))!.accessories).toEqual([]);
      await repo.addAccessory(db, newId, id, { name: 'Dips', sets: 3, reps: 10, weightG: 0 }, now());
      await repo.discardSession(db, id);
      expect(await db.getAllAsync('SELECT * FROM accessory_set', [])).toEqual([]);
      expect((await repo.listAccessories(db)).map((a) => a.name)).toEqual(['Dips']);
    });

    it('backs up accessories, still imports older backups, and exports them to CSV', async () => {
      const db = await freshDb();
      const id = await repo.startSession(db, newId, now());
      const entry = await repo.addAccessory(db, newId, id, { name: 'Face pull', sets: 2, reps: 15, weightG: 12500 }, now());
      const s = (await repo.getSession(db, id))!;
      for (const lift of s.lifts) for (const set of lift.sets) await repo.setReps(db, set.id, 5, now());
      await repo.setAccessoryReps(db, s.accessories[0].sets[0].id, 15, now());
      await repo.finishSession(db, id, now());

      const backup = JSON.parse(JSON.stringify(await repo.exportBackup(db, now())));
      const other = memoryDb();
      await migrate(other);
      await repo.importBackup(other, backup);
      expect((await repo.getSession(other, id))!.accessories).toEqual((await repo.getSession(db, id))!.accessories);

      const old = { ...backup, tables: { ...backup.tables } };
      for (const t of ['accessory', 'session_accessory', 'accessory_set']) delete old.tables[t];
      await repo.importBackup(other, old);
      expect((await repo.getSession(other, id))!.accessories).toEqual([]);

      const csv = (await repo.exportCsv(db, 'kg')).split('\n').filter(Boolean);
      expect(csv).toHaveLength(1 + 15 + 2);
      expect(csv.slice(-2).map((l) => l.split(',').slice(2).join(','))).toEqual(['"Face pull",1,15,15,12.5', '"Face pull",2,15,,12.5']);
      expect(entry).toBeTruthy();
    });
  });
});
