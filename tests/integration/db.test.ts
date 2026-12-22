import { describe, expect, it } from 'vitest';
import { openDatabase } from '../../electron/main/db/connection';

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
           VALUES (?, ?, ?, ?, 'todo', 'non_coding', 'documentation', ?, ?)`
        )
        .run('task_1', 'repo_1', 'ms_1', 'Write readme', now, now);

      ctx.db
        .prepare(
          `INSERT INTO folder_mappings (id, repository_id, category, label, relative_path, created_at, updated_at)
           VALUES (?, ?, 'documentation', 'Documentation', 'docs', ?, ?)`
        )
        .run('fm_1', 'repo_1', now, now);

      ctx.db
        .prepare(
          `INSERT INTO repo_files_cache (id, repository_id, category, relative_path, file_name, updated_at)
           VALUES (?, ?, 'documentation', 'docs/README.md', 'README.md', ?)`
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
});
