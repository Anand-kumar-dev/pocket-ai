import * as SQLite from 'expo-sqlite';

const DB_NAME = 'pocket_ai.db';
const CURRENT_SCHEMA_VERSION = 1;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let ftsAvailable = true;

export function isFtsAvailable(): boolean {
  return ftsAvailable;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);

  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion >= CURRENT_SCHEMA_VERSION) {
    // Probe whether FTS5 tables exist
    try {
      await db.getFirstAsync('SELECT count(*) as c FROM memories_fts LIMIT 1;');
      ftsAvailable = true;
    } catch {
      ftsAvailable = false;
    }
    return;
  }

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY NOT NULL,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      route TEXT NOT NULL DEFAULT 'system',
      latency_ms INTEGER,
      tokens_per_sec REAL,
      image_uri TEXT,
      tool_calls_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conversation
      ON messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'fact',
      importance INTEGER NOT NULL DEFAULT 3,
      embedding_blob BLOB,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      due_at TEXT,
      priority TEXT NOT NULL DEFAULT 'normal',
      completed INTEGER NOT NULL DEFAULT 0,
      notification_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_completed_due
      ON tasks(completed, due_at);

    CREATE TABLE IF NOT EXISTS installed_models (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      local_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      downloaded_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0
    );
  `);

  try {
    await db.execAsync(`
      CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts
        USING fts5(id UNINDEXED, content, category);

      CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts
        USING fts5(id UNINDEXED, title, body);
    `);
    ftsAvailable = true;
  } catch (err) {
    console.warn('[DB] FTS5 unavailable in this runtime, using LIKE fallback:', err);
    ftsAvailable = false;
  }

  await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await runMigrations(db);
      return db;
    })();
  }
  return dbPromise;
}
