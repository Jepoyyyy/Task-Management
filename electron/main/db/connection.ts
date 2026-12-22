import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { runMigrations } from './migrations';
import { seedDefaults } from './seeds';

export interface DatabaseContext {
  db: Database.Database;
  dbPath: string;
  close: () => void;
}

export function openDatabase(dbPath: string): DatabaseContext {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db);
  seedDefaults(db);

  return {
    db,
    dbPath,
    close: () => db.close(),
  };
}
