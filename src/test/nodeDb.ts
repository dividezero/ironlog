// Test helper: an in-memory SQLite database (Node's built-in node:sqlite) behind the app's Db interface.
import type { Db, Param } from '../db/db';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { run(...p: Param[]): unknown; get(...p: Param[]): unknown; all(...p: Param[]): unknown[] };
  };
};

export function memoryDb(): Db {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  const plain = <T,>(v: unknown) => (v === undefined ? null : ({ ...(v as object) } as T));
  return {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params) {
      return raw.prepare(sql).run(...params);
    },
    async getFirstAsync<T>(sql: string, params: Param[]) {
      return plain<T>(raw.prepare(sql).get(...params));
    },
    async getAllAsync<T>(sql: string, params: Param[]) {
      return raw.prepare(sql).all(...params).map((r) => ({ ...(r as object) }) as T);
    },
    async withTransactionAsync(task) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
