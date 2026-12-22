import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../../electron/main/db/connection';
import { runMigrations } from '../../electron/main/db/migrations';

describe('SQLite WAL connection, migrations, and seeds', () => {
  it('creates all 8 core tables, enforces foreign keys, and seeds 8 workflow stages + default settings', () => {
    const ctx = openDatabase(':memory:');
    try {
      const tables = (
        ctx.db
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
          .all() as Array<{ name: string }>
      ).map((r) => r.name);

      expect(tables).toEqual(
        expect.arrayContaining([
          'schema_migrations',
          'repositories',
          'folder_mappings',
          'milestones',
          'tasks',
          'repo_files_cache',
          'workflow_stages',
          'milestone_workflow_stages',
          'workflow_sessions',
          'app_settings',
        ])
      );

      const stages = ctx.db
        .prepare('SELECT id, stage_key, name, sort_order FROM workflow_stages ORDER BY sort_order')
        .all() as Array<{ id: string; stage_key: string; name: string; sort_order: number }>;
      expect(stages).toHaveLength(8);
      expect(stages[0].stage_key).toBe('discover');
      expect(stages[0].id.length).toBe(21);
      expect(stages[7].stage_key).toBe('ship');

      const settings = ctx.db
        .prepare('SELECT key, value FROM app_settings')
        .all() as Array<{ key: string; value: string }>;
      const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
      expect(map.cli_binary_path).toBe('/home/jepoy/.local/bin/agy');
      expect(map.api_port).toBe('43123');
    } finally {
      ctx.close();
    }
  });

  it('cascade-deletes milestones, tasks, folder_mappings, and repo_files_cache when a repository is deleted', () => {
    const ctx = openDatabase(':memory:');
    try {
      const now = new Date().toISOString();
      ctx.db
        .prepare(
          'INSERT INTO repositories (id, name, root_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run('repo_1', 'Demo', '/tmp/demo', now, now);

      ctx.db
        .prepare(
          'INSERT INTO milestones (id, repository_id, title, slug, milestone_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run('ms_1', 'repo_1', 'General', 'general', 'quick', now, now);

      ctx.db
        .prepare(
          `INSERT INTO tasks (id, repository_id, milestone_id, title, status, task_type, folder_category, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'todo', 'non_coding', 'docs', ?, ?)`
        )
        .run('task_1', 'repo_1', 'ms_1', 'Write readme', now, now);

      ctx.db
        .prepare(
          `INSERT INTO folder_mappings (id, repository_id, category, label, relative_path, created_at, updated_at)
           VALUES (?, ?, 'docs', 'docs', 'docs', ?, ?)`
        )
        .run('fm_1', 'repo_1', now, now);

      ctx.db
        .prepare(
          `INSERT INTO repo_files_cache (id, repository_id, category, relative_path, file_name, updated_at)
           VALUES (?, ?, 'docs', 'docs/README.md', 'README.md', ?)`
        )
        .run('fc_1', 'repo_1', now);

      ctx.db.prepare('DELETE FROM repositories WHERE id = ?').run('repo_1');

      expect((ctx.db.prepare('SELECT COUNT(*) as c FROM milestones').get() as { c: number }).c).toBe(0);
      expect((ctx.db.prepare('SELECT COUNT(*) as c FROM tasks').get() as { c: number }).c).toBe(0);
      expect((ctx.db.prepare('SELECT COUNT(*) as c FROM folder_mappings').get() as { c: number }).c).toBe(0);
      expect((ctx.db.prepare('SELECT COUNT(*) as c FROM repo_files_cache').get() as { c: number }).c).toBe(0);
    } finally {
      ctx.close();
    }
  });

  it('migrates legacy v1 schema categories and relaxes workflow_sessions FK cleanly in Migration v2', () => {
    const db = new Database(':memory:');
    try {
      db.pragma('foreign_keys = ON');
      const now = new Date().toISOString();
      db.exec(`
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
        INSERT INTO schema_migrations VALUES (1, '${now}');
        CREATE TABLE repositories (id TEXT PRIMARY KEY, name TEXT NOT NULL, root_path TEXT NOT NULL UNIQUE, is_path_missing INTEGER NOT NULL DEFAULT 0, last_scanned_at TEXT, last_scan_skipped_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE folder_mappings (id TEXT PRIMARY KEY, repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, category TEXT NOT NULL CHECK (category IN ('assets','workflows','documentation','code_repo','agents','custom')), label TEXT NOT NULL, relative_path TEXT NOT NULL, is_auto_detected INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(repository_id, category, relative_path));
        CREATE TABLE milestones (id TEXT PRIMARY KEY, repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, title TEXT NOT NULL, slug TEXT NOT NULL, milestone_type TEXT NOT NULL CHECK (milestone_type IN ('workflow','quick')), description TEXT NOT NULL DEFAULT '', is_default INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(repository_id, slug));
        CREATE TABLE tasks (id TEXT PRIMARY KEY, repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE, task_index TEXT, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', task_type TEXT NOT NULL, target_path TEXT, folder_category TEXT CHECK (folder_category IS NULL OR folder_category IN ('assets','workflows','documentation','code_repo','agents','custom')), linked_files_json TEXT NOT NULL DEFAULT '[]', priority TEXT, due_date TEXT, source_kind TEXT NOT NULL DEFAULT 'manual', source_file TEXT, normalized_title TEXT, is_source_removed INTEGER NOT NULL DEFAULT 0, is_target_missing INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE repo_files_cache (id TEXT PRIMARY KEY, repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, category TEXT NOT NULL, relative_path TEXT NOT NULL, file_name TEXT NOT NULL, is_directory INTEGER NOT NULL DEFAULT 0, size_bytes INTEGER NOT NULL DEFAULT 0, depth INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
        CREATE TABLE workflow_stages (id TEXT PRIMARY KEY, stage_key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, skill_command TEXT NOT NULL, artifact_filename TEXT NOT NULL, sort_order INTEGER NOT NULL, is_enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE workflow_sessions (id TEXT PRIMARY KEY, repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE, milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE, stage_id TEXT NOT NULL REFERENCES workflow_stages(id) ON DELETE CASCADE, cli_binary TEXT NOT NULL, status TEXT NOT NULL, exit_code INTEGER, started_at TEXT NOT NULL, ended_at TEXT);
        CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
      `);
      db.prepare('INSERT INTO repositories (id, name, root_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run('r1', 'Legacy', '/tmp/legacy', now, now);
      db.prepare('INSERT INTO milestones (id, repository_id, title, slug, milestone_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run('m1', 'r1', 'M1', 'm1', 'workflow', now, now);
      db.prepare("INSERT INTO folder_mappings (id, repository_id, category, label, relative_path, created_at, updated_at) VALUES ('fm1','r1','code_repo','Code Repo','src',?,?), ('fm2','r1','documentation','Documentation','docs',?,?), ('fm3','r1','assets','Assets','assets',?,?)").run(now, now, now, now, now, now);
      db.prepare("INSERT INTO tasks (id, repository_id, milestone_id, title, task_type, folder_category, created_at, updated_at) VALUES ('t1','r1','m1','Code','coding','code_repo',?,?), ('t2','r1','m1','Docs','non_coding','documentation',?,?), ('t3','r1','m1','Agent','non_coding','agents',?,?)").run(now, now, now, now, now, now);
      db.prepare("INSERT INTO repo_files_cache (id, repository_id, category, relative_path, file_name, updated_at) VALUES ('c1','r1','code_repo','src/a.ts','a.ts',?), ('c2','r1','workflows','docs/workflows/a.md','a.md',?), ('c3','r1','assets','assets/logo.png','logo.png',?)").run(now, now, now);

      runMigrations(db);

      const fkOn = db.pragma('foreign_keys', { simple: true });
      expect(fkOn).toBe(1);

      const mappings = db.prepare('SELECT id, category FROM folder_mappings ORDER BY id').all() as Array<{ id: string; category: string }>;
      expect(mappings).toEqual([
        { id: 'fm1', category: 'workspace' },
        { id: 'fm2', category: 'docs' },
        { id: 'fm3', category: 'custom' },
      ]);

      const tasks = db.prepare('SELECT id, folder_category FROM tasks ORDER BY id').all() as Array<{ id: string; folder_category: string }>;
      expect(tasks).toEqual([
        { id: 't1', folder_category: 'workspace' },
        { id: 't2', folder_category: 'docs' },
        { id: 't3', folder_category: 'custom' },
      ]);

      const cached = db.prepare('SELECT id, category FROM repo_files_cache ORDER BY id').all() as Array<{ id: string; category: string }>;
      expect(cached).toEqual([
        { id: 'c1', category: 'workspace' },
        { id: 'c2', category: 'docs' },
        { id: 'c3', category: 'custom' },
      ]);

      // Verify workflow_sessions now accepts a milestone override stage_id
      db.prepare("INSERT INTO milestone_workflow_stages (id, milestone_id, stage_key, name, skill_command, artifact_filename, sort_order, is_enabled, created_at, updated_at) VALUES ('ms_stage_1','m1','discover','Discover','/rtm-discover {{slug}}','01-discovery-log.md',1,1,?,?)").run(now, now);
      expect(() =>
        db.prepare("INSERT INTO workflow_sessions (id, repository_id, milestone_id, stage_id, cli_binary, status, started_at) VALUES ('sess_1','r1','m1','ms_stage_1','/usr/bin/agy','running',?)").run(now)
      ).not.toThrow();
    } finally {
      db.close();
    }
  });
});
