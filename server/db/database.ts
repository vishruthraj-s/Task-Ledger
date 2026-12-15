import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface DbContext {
  db: DatabaseSync;
  dbPath: string;
  canConnect: () => boolean;
  getAppliedMigrations: () => string[];
}

let cachedContext: DbContext | null = null;

function resolveDbPath(): string {
  const configured = process.env.DB_PATH?.trim();
  if (configured) {
    return path.resolve(process.cwd(), configured);
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'todo.db');
}

function applyMigrations(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS _MigrationsHistory (
      MigrationId TEXT PRIMARY KEY,
      AppliedAt TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare('SELECT MigrationId FROM _MigrationsHistory')
    .all() as { MigrationId: string }[];
  const applied = new Set(appliedRows.map((r) => r.MigrationId));

  const migrations: { id: string; sql: string }[] = [
    {
      id: '20261201_InitialCreate',
      sql: `
        CREATE TABLE IF NOT EXISTS TodoItems (
          Id INTEGER PRIMARY KEY AUTOINCREMENT,
          Title TEXT NOT NULL CHECK(length(Title) >= 1 AND length(Title) <= 100),
          Description TEXT NULL CHECK(Description IS NULL OR length(Description) <= 500),
          IsCompleted INTEGER NOT NULL DEFAULT 0 CHECK(IsCompleted IN (0, 1)),
          CreatedAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS IX_TodoItems_IsCompleted ON TodoItems(IsCompleted);
      `,
    },
    {
      id: '20261202_AddDueDate',
      sql: `
        ALTER TABLE TodoItems ADD COLUMN DueDate TEXT NULL;
      `,
    },
    {
      id: '20261203_AddCategoriesAndComments',
      sql: `
        CREATE TABLE IF NOT EXISTS Categories (
          Id INTEGER PRIMARY KEY AUTOINCREMENT,
          Name TEXT NOT NULL CHECK(length(Name) >= 2 AND length(Name) <= 50),
          Color TEXT NOT NULL CHECK(length(Color) <= 7)
        );
        CREATE UNIQUE INDEX IF NOT EXISTS IX_Categories_Name ON Categories(Name COLLATE NOCASE);

        ALTER TABLE TodoItems ADD COLUMN CategoryId INTEGER NULL REFERENCES Categories(Id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS IX_TodoItems_CategoryId ON TodoItems(CategoryId);

        CREATE TABLE IF NOT EXISTS TodoComments (
          Id INTEGER PRIMARY KEY AUTOINCREMENT,
          TodoItemId INTEGER NOT NULL REFERENCES TodoItems(Id) ON DELETE CASCADE,
          Author TEXT NOT NULL CHECK(length(Author) >= 1 AND length(Author) <= 50),
          Text TEXT NOT NULL CHECK(length(Text) >= 1 AND length(Text) <= 300),
          CreatedAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS IX_TodoComments_TodoItemId ON TodoComments(TodoItemId);
      `,
    },
    {
      id: '20261204_AddUsers',
      sql: `
        CREATE TABLE IF NOT EXISTS Users (
          Id INTEGER PRIMARY KEY AUTOINCREMENT,
          FullName TEXT NOT NULL CHECK(length(FullName) >= 2 AND length(FullName) <= 80),
          Email TEXT NOT NULL CHECK(length(Email) <= 100),
          PasswordHash TEXT NOT NULL,
          Role TEXT NOT NULL DEFAULT 'User' CHECK(Role IN ('User', 'Admin')),
          CreatedAt TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS IX_Users_Email ON Users(Email);
      `,
    },
  ];

  const insertMigration = db.prepare(
    'INSERT INTO _MigrationsHistory (MigrationId, AppliedAt) VALUES (?, ?)',
  );

  for (const migration of migrations) {
    if (applied.has(migration.id)) continue;
    db.exec('BEGIN');
    try {
      db.exec(migration.sql);
      insertMigration.run(migration.id, new Date().toISOString());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export function getDbContext(): DbContext {
  if (cachedContext) {
    return cachedContext;
  }

  const dbPath = resolveDbPath();
  const parentDir = path.dirname(dbPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  applyMigrations(db);

  cachedContext = {
    db,
    dbPath,
    canConnect: () => {
      try {
        const row = db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
        return row?.ok === 1;
      } catch {
        return false;
      }
    },
    getAppliedMigrations: () => {
      const rows = db
        .prepare('SELECT MigrationId FROM _MigrationsHistory ORDER BY MigrationId ASC')
        .all() as { MigrationId: string }[];
      return rows.map((r) => r.MigrationId);
    },
  };

  return cachedContext;
}
