import { DEFAULT_EXERCISES, nextTemplate, type ExerciseConfig, type ExerciseId, type TemplateId } from '../domain/program';
import { progress, type LiftState, type Outcome, type SetResult } from '../domain/progression';
import { DEFAULT_GEAR, type Unit } from '../domain/units';
import type { Db } from './db';

// ---------- settings ----------

export interface Settings {
  unit: Unit;
  nextTemplate: TemplateId;
  barG: number;
  platesG: number[];
  setupDone: boolean;
}

export async function getSettings(db: Db): Promise<Settings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings', []);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const unit = (map.get('unit') as Unit) ?? 'kg';
  return {
    unit,
    nextTemplate: (map.get('next_template') as TemplateId) ?? 'A',
    barG: Number(map.get('bar_g') ?? DEFAULT_GEAR[unit].barG),
    platesG: map.has('plates_g') ? (JSON.parse(map.get('plates_g')!) as number[]) : DEFAULT_GEAR[unit].platesG,
    setupDone: map.get('setup_done') === '1',
  };
}

export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

/** Smallest weight change that can be loaded: one of the smallest plates on each side. */
export function minStepG(settings: Settings): number {
  return settings.platesG.length ? 2 * Math.min(...settings.platesG) : 2500;
}

// ---------- exercises and lift state ----------

interface ExerciseRow {
  id: ExerciseId;
  name: string;
  sets: number;
  reps: number;
  increment_g: number;
  deload_pct: number;
  misses_before_deload: number;
  rest_success_s: number;
  rest_fail_s: number;
}

const toConfig = (r: ExerciseRow): ExerciseConfig => ({
  id: r.id,
  name: r.name,
  sets: r.sets,
  reps: r.reps,
  incrementG: r.increment_g,
  deloadPct: r.deload_pct,
  missesBeforeDeload: r.misses_before_deload,
  restSuccessS: r.rest_success_s,
  restFailS: r.rest_fail_s,
});

const ORDER = DEFAULT_EXERCISES.map((e) => e.id);

export async function getExercises(db: Db): Promise<ExerciseConfig[]> {
  const rows = await db.getAllAsync<ExerciseRow>('SELECT * FROM exercise', []);
  return rows.map(toConfig).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
}

export async function updateExercise(
  db: Db,
  id: ExerciseId,
  patch: Partial<Pick<ExerciseConfig, 'incrementG' | 'restSuccessS' | 'restFailS'>>,
): Promise<void> {
  const cols: [string, number | undefined][] = [
    ['increment_g', patch.incrementG],
    ['rest_success_s', patch.restSuccessS],
    ['rest_fail_s', patch.restFailS],
  ];
  for (const [col, value] of cols) {
    if (value !== undefined) await db.runAsync(`UPDATE exercise SET ${col} = ? WHERE id = ?`, [value, id]);
  }
}

export async function getLiftStates(db: Db): Promise<Record<string, LiftState>> {
  const rows = await db.getAllAsync<{ exercise_id: string; working_weight_g: number; miss_streak: number }>(
    'SELECT exercise_id, working_weight_g, miss_streak FROM lift_state',
    [],
  );
  return Object.fromEntries(
    rows.map((r) => [r.exercise_id, { workingWeightG: r.working_weight_g, missStreak: r.miss_streak }]),
  );
}

export async function setWorkingWeight(db: Db, id: ExerciseId, weightG: number, now: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO lift_state (exercise_id, working_weight_g, miss_streak, updated_at) VALUES (?, ?, 0, ?)
     ON CONFLICT(exercise_id) DO UPDATE SET working_weight_g = excluded.working_weight_g, updated_at = excluded.updated_at`,
    [id, weightG, now],
  );
}

/** First run: pick units and starting weights. Switches increments to 5 lb / 10 lb when using pounds. */
export async function completeSetup(
  db: Db,
  unit: Unit,
  weightsG: Record<ExerciseId, number>,
  now: string,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await setSetting(db, 'unit', unit);
    await setSetting(db, 'bar_g', String(DEFAULT_GEAR[unit].barG));
    await setSetting(db, 'plates_g', JSON.stringify(DEFAULT_GEAR[unit].platesG));
    for (const e of DEFAULT_EXERCISES) {
      const inc = unit === 'lb' ? (e.id === 'deadlift' ? 4536 : 2268) : e.incrementG;
      await db.runAsync('UPDATE exercise SET increment_g = ? WHERE id = ?', [inc, e.id]);
      await setWorkingWeight(db, e.id, weightsG[e.id], now);
    }
    await setSetting(db, 'setup_done', '1');
  });
}

// ---------- sessions ----------

export type SessionStatus = 'active' | 'done' | 'discarded';

export interface SetEntry {
  id: string;
  index: number;
  targetReps: number;
  repsDone: number | null;
}

export interface SessionLift {
  exercise: ExerciseConfig;
  weightG: number;
  sets: SetEntry[];
  outcome: Outcome | null;
  nextWeightG: number | null;
}

export interface SessionDetail {
  id: string;
  templateId: TemplateId;
  startedAt: string;
  finishedAt: string | null;
  status: SessionStatus;
  note: string | null;
  lifts: SessionLift[];
}

interface SessionRow {
  id: string;
  template_id: TemplateId;
  started_at: string;
  finished_at: string | null;
  status: SessionStatus;
  note: string | null;
}

export async function getActiveSession(db: Db): Promise<SessionRow | null> {
  return db.getFirstAsync<SessionRow>("SELECT * FROM session WHERE status = 'active' ORDER BY started_at DESC LIMIT 1", []);
}

export async function startSession(db: Db, newId: () => string, now: string): Promise<string> {
  const existing = await getActiveSession(db);
  if (existing) return existing.id;

  const settings = await getSettings(db);
  const exercises = await getExercises(db);
  const states = await getLiftStates(db);
  const template = await db.getAllAsync<{ exercise_id: ExerciseId }>(
    'SELECT exercise_id FROM workout_template WHERE id = ? ORDER BY position',
    [settings.nextTemplate],
  );
  const sessionId = newId();

  await db.withTransactionAsync(async () => {
    await db.runAsync("INSERT INTO session (id, template_id, started_at, status) VALUES (?, ?, ?, 'active')", [
      sessionId,
      settings.nextTemplate,
      now,
    ]);
    for (const { exercise_id } of template) {
      const ex = exercises.find((e) => e.id === exercise_id);
      if (!ex) continue;
      const weight = states[exercise_id]?.workingWeightG ?? 20000;
      for (let i = 0; i < ex.sets; i++) {
        await db.runAsync(
          'INSERT INTO set_log (id, session_id, exercise_id, set_index, target_reps, reps_done, weight_g) VALUES (?, ?, ?, ?, ?, NULL, ?)',
          [newId(), sessionId, exercise_id, i, ex.reps, weight],
        );
      }
    }
  });
  return sessionId;
}

export async function getSession(db: Db, id: string): Promise<SessionDetail | null> {
  const s = await db.getFirstAsync<SessionRow>('SELECT * FROM session WHERE id = ?', [id]);
  if (!s) return null;
  const exercises = await getExercises(db);
  const order = await db.getAllAsync<{ exercise_id: string; position: number }>(
    'SELECT exercise_id, position FROM workout_template WHERE id = ?',
    [s.template_id],
  );
  const sets = await db.getAllAsync<{
    id: string;
    exercise_id: string;
    set_index: number;
    target_reps: number;
    reps_done: number | null;
    weight_g: number;
  }>('SELECT * FROM set_log WHERE session_id = ? ORDER BY set_index', [id]);
  const results = await db.getAllAsync<{ exercise_id: string; outcome: Outcome; next_weight_g: number }>(
    'SELECT exercise_id, outcome, next_weight_g FROM session_lift WHERE session_id = ?',
    [id],
  );

  const ids = [...new Set(sets.map((r) => r.exercise_id))].sort(
    (a, b) =>
      (order.find((o) => o.exercise_id === a)?.position ?? 99) - (order.find((o) => o.exercise_id === b)?.position ?? 99),
  );
  const lifts: SessionLift[] = [];
  for (const exId of ids) {
    const exercise = exercises.find((e) => e.id === exId);
    if (!exercise) continue;
    const mine = sets.filter((r) => r.exercise_id === exId);
    const result = results.find((r) => r.exercise_id === exId);
    lifts.push({
      exercise,
      weightG: mine[0]?.weight_g ?? 0,
      sets: mine.map((r) => ({ id: r.id, index: r.set_index, targetReps: r.target_reps, repsDone: r.reps_done })),
      outcome: result?.outcome ?? null,
      nextWeightG: result?.next_weight_g ?? null,
    });
  }
  return {
    id: s.id,
    templateId: s.template_id,
    startedAt: s.started_at,
    finishedAt: s.finished_at,
    status: s.status,
    note: s.note,
    lifts,
  };
}

/** Saves one set tap. Called on every tap, so a killed app loses nothing. */
export async function setReps(db: Db, setId: string, reps: number | null, now: string): Promise<void> {
  await db.runAsync('UPDATE set_log SET reps_done = ?, logged_at = ? WHERE id = ?', [reps, reps === null ? null : now, setId]);
}

/** Changes today's weight for one lift (all its sets in this session). */
export async function setSessionWeight(db: Db, sessionId: string, exerciseId: string, weightG: number): Promise<void> {
  await db.runAsync('UPDATE set_log SET weight_g = ? WHERE session_id = ? AND exercise_id = ?', [
    weightG,
    sessionId,
    exerciseId,
  ]);
}

export async function setSessionNote(db: Db, sessionId: string, note: string): Promise<void> {
  await db.runAsync('UPDATE session SET note = ? WHERE id = ?', [note || null, sessionId]);
}

export interface FinishSummary {
  exerciseId: string;
  name: string;
  outcome: Outcome;
  weightG: number;
  nextWeightG: number;
}

/** Ends a session: applies progression to each lift, stores the result, and flips to the other workout. */
export async function finishSession(db: Db, sessionId: string, now: string): Promise<FinishSummary[]> {
  const detail = await getSession(db, sessionId);
  if (!detail || detail.status !== 'active') return [];
  const settings = await getSettings(db);
  const states = await getLiftStates(db);
  const step = minStepG(settings);
  const summary: FinishSummary[] = [];

  await db.withTransactionAsync(async () => {
    for (const lift of detail.lifts) {
      const before = states[lift.exercise.id] ?? { workingWeightG: lift.weightG, missStreak: 0 };
      const reps: SetResult[] = lift.sets.map((s) => s.repsDone);
      const result = progress(lift.exercise, before, reps, lift.weightG, step);
      await db.runAsync(
        `INSERT INTO session_lift (session_id, exercise_id, weight_before_g, miss_streak_before, outcome, next_weight_g)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sessionId, lift.exercise.id, before.workingWeightG, before.missStreak, result.outcome, result.next.workingWeightG],
      );
      await db.runAsync(
        `INSERT INTO lift_state (exercise_id, working_weight_g, miss_streak, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(exercise_id) DO UPDATE SET working_weight_g = excluded.working_weight_g,
           miss_streak = excluded.miss_streak, updated_at = excluded.updated_at`,
        [lift.exercise.id, result.next.workingWeightG, result.next.missStreak, now],
      );
      summary.push({
        exerciseId: lift.exercise.id,
        name: lift.exercise.name,
        outcome: result.outcome,
        weightG: lift.weightG,
        nextWeightG: result.next.workingWeightG,
      });
    }
    await db.runAsync("UPDATE session SET status = 'done', finished_at = ? WHERE id = ?", [now, sessionId]);
    await setSetting(db, 'next_template', nextTemplate(detail.templateId));
  });
  return summary;
}

/** Throws away an unfinished session and its sets. */
export async function discardSession(db: Db, sessionId: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM set_log WHERE session_id = ?', [sessionId]);
    await db.runAsync('DELETE FROM session_lift WHERE session_id = ?', [sessionId]);
    await db.runAsync('DELETE FROM session WHERE id = ?', [sessionId]);
  });
}

/**
 * Corrects a set in a finished session, then re-runs progression for that lift
 * from this session forward so later weights follow from the corrected result.
 */
export async function editPastSet(db: Db, setId: string, reps: number | null, now: string): Promise<void> {
  const row = await db.getFirstAsync<{ session_id: string; exercise_id: string }>(
    'SELECT session_id, exercise_id FROM set_log WHERE id = ?',
    [setId],
  );
  if (!row) return;
  await db.withTransactionAsync(async () => {
    await setReps(db, setId, reps, now);
    await replayLift(db, row.exercise_id, row.session_id, now);
  });
}

async function replayLift(db: Db, exerciseId: string, fromSessionId: string, now: string): Promise<void> {
  const exercise = (await getExercises(db)).find((e) => e.id === exerciseId);
  if (!exercise) return;
  const step = minStepG(await getSettings(db));
  const chain = await db.getAllAsync<{ session_id: string; weight_before_g: number; miss_streak_before: number }>(
    `SELECT sl.session_id, sl.weight_before_g, sl.miss_streak_before
       FROM session_lift sl JOIN session s ON s.id = sl.session_id
      WHERE sl.exercise_id = ? AND s.status = 'done'
        AND s.started_at >= (SELECT started_at FROM session WHERE id = ?)
      ORDER BY s.started_at`,
    [exerciseId, fromSessionId],
  );
  if (!chain.length) return;

  let state: LiftState = { workingWeightG: chain[0].weight_before_g, missStreak: chain[0].miss_streak_before };
  for (const link of chain) {
    const sets = await db.getAllAsync<{ reps_done: number | null; weight_g: number }>(
      'SELECT reps_done, weight_g FROM set_log WHERE session_id = ? AND exercise_id = ? ORDER BY set_index',
      [link.session_id, exerciseId],
    );
    const result = progress(exercise, state, sets.map((s) => s.reps_done), sets[0]?.weight_g ?? state.workingWeightG, step);
    await db.runAsync(
      `UPDATE session_lift SET weight_before_g = ?, miss_streak_before = ?, outcome = ?, next_weight_g = ?
        WHERE session_id = ? AND exercise_id = ?`,
      [state.workingWeightG, state.missStreak, result.outcome, result.next.workingWeightG, link.session_id, exerciseId],
    );
    state = result.next;
  }
  await db.runAsync('UPDATE lift_state SET working_weight_g = ?, miss_streak = ?, updated_at = ? WHERE exercise_id = ?', [
    state.workingWeightG,
    state.missStreak,
    now,
    exerciseId,
  ]);
}

// ---------- history and progress ----------

export interface HistoryItem {
  id: string;
  templateId: TemplateId;
  startedAt: string;
  lifts: { name: string; weightG: number; outcome: Outcome }[];
}

export async function listHistory(db: Db): Promise<HistoryItem[]> {
  const sessions = await db.getAllAsync<SessionRow>(
    "SELECT * FROM session WHERE status = 'done' ORDER BY started_at DESC",
    [],
  );
  const lifts = await db.getAllAsync<{ session_id: string; name: string; outcome: Outcome; weight_g: number; position: number }>(
    `SELECT sl.session_id, e.name, sl.outcome,
            (SELECT weight_g FROM set_log WHERE session_id = sl.session_id AND exercise_id = sl.exercise_id LIMIT 1) AS weight_g,
            COALESCE((SELECT position FROM workout_template wt JOIN session s ON s.template_id = wt.id
                       WHERE s.id = sl.session_id AND wt.exercise_id = sl.exercise_id), 99) AS position
       FROM session_lift sl JOIN exercise e ON e.id = sl.exercise_id`,
    [],
  );
  return sessions.map((s) => ({
    id: s.id,
    templateId: s.template_id,
    startedAt: s.started_at,
    lifts: lifts
      .filter((l) => l.session_id === s.id)
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ name: l.name, weightG: l.weight_g, outcome: l.outcome })),
  }));
}

export interface WeightPoint {
  date: string;
  weightG: number;
  outcome: Outcome;
}

export async function weightHistory(db: Db, exerciseId: string): Promise<WeightPoint[]> {
  const rows = await db.getAllAsync<{ started_at: string; weight_g: number; outcome: Outcome }>(
    `SELECT s.started_at, sl.outcome,
            (SELECT weight_g FROM set_log WHERE session_id = s.id AND exercise_id = sl.exercise_id LIMIT 1) AS weight_g
       FROM session_lift sl JOIN session s ON s.id = sl.session_id
      WHERE sl.exercise_id = ? AND s.status = 'done'
      ORDER BY s.started_at`,
    [exerciseId],
  );
  return rows.map((r) => ({ date: r.started_at, weightG: r.weight_g, outcome: r.outcome }));
}

// ---------- backup ----------

const BACKUP_TABLES = ['exercise', 'lift_state', 'workout_template', 'session', 'set_log', 'session_lift', 'settings'] as const;

export interface Backup {
  format: 'ironlog-backup';
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, string | number | null>[]>;
}

export async function exportBackup(db: Db, now: string): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const t of BACKUP_TABLES) tables[t] = await db.getAllAsync(`SELECT * FROM ${t}`, []);
  return { format: 'ironlog-backup', version: 1, exportedAt: now, tables };
}

/** Replaces all local data with a backup. Throws (and changes nothing) if the file isn't a valid backup. */
export async function importBackup(db: Db, data: unknown): Promise<void> {
  const b = data as Partial<Backup>;
  if (!b || b.format !== 'ironlog-backup' || b.version !== 1 || typeof b.tables !== 'object' || !b.tables) {
    throw new Error('This file is not an Ironlog backup.');
  }
  const tables = b.tables;
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(tables[t])) throw new Error(`Backup is missing the ${t} table.`);
  }
  await db.withTransactionAsync(async () => {
    for (const t of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`, []);
    for (const t of BACKUP_TABLES) {
      for (const row of tables[t]) {
        const cols = Object.keys(row);
        if (!cols.every((c) => /^[a-z_]+$/.test(c))) throw new Error('Backup has an invalid column name.');
        await db.runAsync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((c) => row[c] ?? null),
        );
      }
    }
  });
}

export async function exportCsv(db: Db, unit: Unit): Promise<string> {
  const rows = await db.getAllAsync<{
    started_at: string;
    template_id: string;
    name: string;
    set_index: number;
    target_reps: number;
    reps_done: number | null;
    weight_g: number;
  }>(
    `SELECT s.started_at, s.template_id, e.name, sl.set_index, sl.target_reps, sl.reps_done, sl.weight_g
       FROM set_log sl JOIN session s ON s.id = sl.session_id JOIN exercise e ON e.id = sl.exercise_id
      WHERE s.status = 'done'
      ORDER BY s.started_at, e.id, sl.set_index`,
    [],
  );
  const factor = unit === 'kg' ? 1000 : 453.59237;
  const lines = [`date,workout,exercise,set,target_reps,reps_done,weight_${unit}`];
  for (const r of rows) {
    lines.push(
      [r.started_at, r.template_id, `"${r.name}"`, r.set_index + 1, r.target_reps, r.reps_done ?? '', Math.round((r.weight_g / factor) * 100) / 100].join(','),
    );
  }
  return lines.join('\n') + '\n';
}
