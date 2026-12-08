import { DEFAULT_EXERCISES, TEMPLATES } from '../domain/program';
import type { Db } from './db';
import { MIGRATIONS } from './schema';

/** Brings the schema up to date. Version 0 -> 1 also seeds the lifts, templates and default settings. */
export async function migrate(db: Db): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;

  for (let version = current; version < MIGRATIONS.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
      if (version === 0) {
        for (const e of DEFAULT_EXERCISES) {
          await db.runAsync(
            `INSERT INTO exercise (id, name, sets, reps, increment_g, deload_pct, misses_before_deload, rest_success_s, rest_fail_s)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [e.id, e.name, e.sets, e.reps, e.incrementG, e.deloadPct, e.missesBeforeDeload, e.restSuccessS, e.restFailS],
          );
        }
        for (const [templateId, exercises] of Object.entries(TEMPLATES)) {
          for (const [position, exerciseId] of exercises.entries()) {
            await db.runAsync('INSERT INTO workout_template (id, position, exercise_id) VALUES (?, ?, ?)', [
              templateId,
              position,
              exerciseId,
            ]);
          }
        }
        await db.runAsync("INSERT INTO settings (key, value) VALUES ('next_template', 'A'), ('unit', 'kg')", []);
      }
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
