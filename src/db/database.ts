import * as SQLite from 'expo-sqlite';
import type { Db } from './db';
import { migrate } from './migrate';

const DB_NAME = 'ironlog.db';
let opening: Promise<Db> | null = null;

/** Opens the on-device database once (WAL mode, foreign keys on) and runs pending migrations. */
export function getDb(): Promise<Db> {
  if (!opening) {
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      return db;
    })();
  }
  return opening;
}

export const DATABASE_NAME = DB_NAME;
