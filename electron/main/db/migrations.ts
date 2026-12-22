import type Database from 'better-sqlite3';

interface Migration {
  version: number;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS repositories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        root_path TEXT NOT NULL UNIQUE,
        is_path_missing INTEGER NOT NULL DEFAULT 0,
        last_scanned_at TEXT,
        last_scan_skipped_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folder_mappings (
        id TEXT PRIMARY KEY,
        repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (category IN ('assets','workflows','documentation','code_repo','agents','custom')),
        label TEXT NOT NULL,
        relative_path TEXT NOT NULL,
        is_auto_detected INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(repository_id, category, relative_path)
      );

      CREATE TABLE IF NOT EXISTS milestones (
        id TEXT PRIMARY KEY,
        repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        milestone_type TEXT NOT NULL CHECK (milestone_type IN ('workflow','quick')),
        description TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(repository_id, slug)
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
        task_index TEXT,
        title TEXT NOT NULL CHECK (length(title) >= 1 AND length(title) <= 200),
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done')),
        task_type TEXT NOT NULL CHECK (task_type IN ('coding','non_coding')),
        target_path TEXT,
        folder_category TEXT CHECK (folder_category IS NULL OR folder_category IN ('assets','workflows','documentation','code_repo','agents','custom')),
        linked_files_json TEXT NOT NULL DEFAULT '[]',
        priority TEXT CHECK (priority IS NULL OR priority IN ('low','medium','high')),
        due_date TEXT,
        source_kind TEXT NOT NULL DEFAULT 'manual' CHECK (source_kind IN ('manual','markdown_scan')),
        source_file TEXT,
        normalized_title TEXT,
        is_source_removed INTEGER NOT NULL DEFAULT 0,
        is_target_missing INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_md_dedup
        ON tasks(repository_id, source_file, normalized_title)
        WHERE source_kind = 'markdown_scan';
      CREATE INDEX IF NOT EXISTS idx_tasks_repo_status ON tasks(repository_id, status);
      CREATE INDEX IF NOT EXISTS idx_tasks_milestone_status ON tasks(milestone_id, status);

      CREATE TABLE IF NOT EXISTS repo_files_cache (
        id TEXT PRIMARY KEY,
        repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        relative_path TEXT NOT NULL,
        file_name TEXT NOT NULL,
        is_directory INTEGER NOT NULL DEFAULT 0,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        depth INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_files_cache_repo_cat ON repo_files_cache(repository_id, category);

      CREATE TABLE IF NOT EXISTS workflow_stages (
        id TEXT PRIMARY KEY,
        stage_key TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        skill_command TEXT NOT NULL,
        artifact_filename TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workflow_sessions (
        id TEXT PRIMARY KEY,
        repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
        stage_id TEXT NOT NULL REFERENCES workflow_stages(id) ON DELETE CASCADE,
        cli_binary TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('running','completed','failed','closed_manual')),
        exit_code INTEGER,
        started_at TEXT NOT NULL,
        ended_at TEXT
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
];

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
      (r) => r.version
    )
  );

  const recordStmt = db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)');

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }
    const tx = db.transaction(() => {
      db.exec(migration.sql);
      recordStmt.run(migration.version, new Date().toISOString());
    });
    tx();
  }
}
