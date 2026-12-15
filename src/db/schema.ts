/**
 * Database migrations. Each entry moves the schema up one version (PRAGMA user_version).
 * Never edit a shipped migration; append a new one.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE exercise (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    sets INTEGER NOT NULL,
    reps INTEGER NOT NULL,
    increment_g INTEGER NOT NULL,
    deload_pct REAL NOT NULL,
    misses_before_deload INTEGER NOT NULL,
    rest_success_s INTEGER NOT NULL,
    rest_fail_s INTEGER NOT NULL
  );
  CREATE TABLE lift_state (
    exercise_id TEXT PRIMARY KEY NOT NULL REFERENCES exercise(id),
    working_weight_g INTEGER NOT NULL,
    miss_streak INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE workout_template (
    id TEXT NOT NULL,
    position INTEGER NOT NULL,
    exercise_id TEXT NOT NULL REFERENCES exercise(id),
    PRIMARY KEY (id, position)
  );
  CREATE TABLE session (
    id TEXT PRIMARY KEY NOT NULL,
    template_id TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    status TEXT NOT NULL CHECK (status IN ('active', 'done', 'discarded')),
    note TEXT
  );
  CREATE TABLE set_log (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL REFERENCES exercise(id),
    set_index INTEGER NOT NULL,
    target_reps INTEGER NOT NULL,
    reps_done INTEGER,
    weight_g INTEGER NOT NULL,
    logged_at TEXT
  );
  CREATE INDEX set_log_session ON set_log(session_id);
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE session_lift (
    session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL REFERENCES exercise(id),
    weight_before_g INTEGER NOT NULL,
    miss_streak_before INTEGER NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN ('success', 'miss', 'deload')),
    next_weight_g INTEGER NOT NULL,
    PRIMARY KEY (session_id, exercise_id)
  );
  `,
  `
  CREATE TABLE accessory (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE session_accessory (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
    accessory_id TEXT NOT NULL REFERENCES accessory(id),
    position INTEGER NOT NULL,
    weight_g INTEGER NOT NULL,
    target_reps INTEGER NOT NULL
  );
  CREATE INDEX session_accessory_session ON session_accessory(session_id);
  CREATE TABLE accessory_set (
    id TEXT PRIMARY KEY NOT NULL,
    session_accessory_id TEXT NOT NULL REFERENCES session_accessory(id) ON DELETE CASCADE,
    set_index INTEGER NOT NULL,
    reps_done INTEGER,
    logged_at TEXT
  );
  CREATE INDEX accessory_set_parent ON accessory_set(session_accessory_id);
  `,
];
