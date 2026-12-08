import * as SQLite from 'expo-sqlite';
import { DEFAULT_EXERCISES, TEMPLATES } from '../domain/program';
import { MIGRATIONS } from './schema';

const DB_NAME = 'ironlog.db';

/** Opens the database, turns on WAL and foreign keys, and runs any pending migrations. */
export async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (let version = current; version < MIGRATIONS.length; version++) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(MIGRATIONS[version]);
      if (version === 0) {
        for (const e of DEFAULT_EXERCISES) {
          await txn.runAsync(
            `INSERT INTO exercise (id, name, sets, reps, increment_g, deload_pct, misses_before_deload, rest_success_s, rest_fail_s)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [e.id, e.name, e.sets, e.reps, e.incrementG, e.deloadPct, e.missesBeforeDeload, e.restSuccessS, e.restFailS],
          );
        }
        for (const [templateId, exercises] of Object.entries(TEMPLATES)) {
          for (const [position, exerciseId] of exercises.entries()) {
            await txn.runAsync('INSERT INTO workout_template (id, position, exercise_id) VALUES (?, ?, ?)', [
              templateId,
              position,
              exerciseId,
            ]);
          }
        }
        await txn.runAsync("INSERT INTO settings (key, value) VALUES ('next_template', 'A'), ('unit', 'kg')", []);
      }
      await txn.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }

  return db;
}
