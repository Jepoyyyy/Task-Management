import type Database from 'better-sqlite3';
import { basename, isAbsolute, normalize } from 'path';
import { nanoid } from 'nanoid';
import {
  CreateRepositorySchema,
  DomainError,
  ERROR_CODES,
  UpdateFolderMappingsSchema,
  UpdateRepositorySchema,
  type CachedFile,
  type FolderCategory,
  type FolderMapping,
  type Repository,
  type RepositorySummary,
} from '@shared/contracts';
import { isExistingDirectory, normalizeAbsolutePath } from '../utils/path-utils';

interface RepoRow {
  id: string;
  name: string;
  root_path: string;
  is_path_missing: number;
  last_scanned_at: string | null;
  last_scan_skipped_count: number;
  created_at: string;
  updated_at: string;
}

interface RepoSummaryRow extends RepoRow {
  task_count: number;
  done_task_count: number;
  milestone_count: number;
}

interface MappingRow {
  id: string;
  repository_id: string;
  category: FolderCategory;
  label: string;
  relative_path: string;
  is_auto_detected: number;
  created_at: string;
  updated_at: string;
}

interface FileCacheRow {
  id: string;
  repository_id: string;
  category: string;
  relative_path: string;
  file_name: string;
  is_directory: number;
  size_bytes: number;
  depth: number;
  updated_at: string;
}

function mapRepo(row: RepoRow): Repository {
  return {
    id: row.id,
    name: row.name,
    root_path: row.root_path,
    is_path_missing: Boolean(row.is_path_missing),
    last_scanned_at: row.last_scanned_at,
    last_scan_skipped_count: row.last_scan_skipped_count,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapMapping(row: MappingRow): FolderMapping {
  return {
    id: row.id,
    repository_id: row.repository_id,
    category: row.category,
    label: row.label,
    relative_path: row.relative_path,
    is_auto_detected: Boolean(row.is_auto_detected),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export class RepoService {
  constructor(private readonly db: Database.Database) {}

  list(activePtyRepoIds?: Set<string>): RepositorySummary[] {
    const rows = this.db
      .prepare(
        `
        SELECT r.*,
          (SELECT COUNT(*) FROM tasks t WHERE t.repository_id = r.id) AS task_count,
          (SELECT COUNT(*) FROM tasks t WHERE t.repository_id = r.id AND t.status = 'done') AS done_task_count,
          (SELECT COUNT(*) FROM milestones m WHERE m.repository_id = r.id) AS milestone_count
        FROM repositories r
        ORDER BY r.created_at DESC
        `
      )
      .all() as RepoSummaryRow[];

    return rows.map((row) => ({
      ...mapRepo(row),
      task_count: row.task_count,
      done_task_count: row.done_task_count,
      milestone_count: row.milestone_count,
      has_active_pty: activePtyRepoIds ? activePtyRepoIds.has(row.id) : false,
    }));
  }

  getById(id: string): Repository {
    const row = this.db.prepare('SELECT * FROM repositories WHERE id = ?').get(id) as RepoRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Repository '${id}' not found`, 404);
    }
    return mapRepo(row);
  }

  /**
   * Registers a repository in SQLite WITHOUT scanning disk upfront (BR-03, D-019).
   */
  create(input: unknown): Repository {
    const parsed = CreateRepositorySchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid repository input', 400, parsed.error.flatten());
    }

    const normalizedPath = normalizeAbsolutePath(parsed.data.root_path);
    if (!isExistingDirectory(normalizedPath)) {
      throw new DomainError(
        ERROR_CODES.REPO_PATH_INVALID,
        `Directory does not exist on disk: ${normalizedPath}`,
        400
      );
    }

    const existing = this.db
      .prepare('SELECT id FROM repositories WHERE root_path = ?')
      .get(normalizedPath) as { id: string } | undefined;
    if (existing) {
      throw new DomainError(
        ERROR_CODES.REPO_PATH_DUPLICATE,
        `Repository path is already registered: ${normalizedPath}`,
        409
      );
    }

    const id = nanoid();
    const now = new Date().toISOString();
    const name = parsed.data.name?.trim() || basename(normalizedPath) || normalizedPath;

    this.db
      .prepare(
        `
        INSERT INTO repositories (id, name, root_path, is_path_missing, last_scanned_at, last_scan_skipped_count, created_at, updated_at)
        VALUES (?, ?, ?, 0, NULL, 0, ?, ?)
        `
      )
      .run(id, name, normalizedPath, now, now);

    return this.getById(id);
  }

  update(id: string, input: unknown): Repository {
    const current = this.getById(id);
    const parsed = UpdateRepositorySchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid repository update input', 400, parsed.error.flatten());
    }

    let nextPath = current.root_path;
    let isPathMissing = current.is_path_missing ? 1 : 0;

    if (parsed.data.root_path !== undefined) {
      nextPath = normalizeAbsolutePath(parsed.data.root_path);
      if (!isExistingDirectory(nextPath)) {
        throw new DomainError(
          ERROR_CODES.REPO_PATH_INVALID,
          `Directory does not exist on disk: ${nextPath}`,
          400
        );
      }
      const duplicate = this.db
        .prepare('SELECT id FROM repositories WHERE root_path = ? AND id != ?')
        .get(nextPath, id) as { id: string } | undefined;
      if (duplicate) {
        throw new DomainError(
          ERROR_CODES.REPO_PATH_DUPLICATE,
          `Repository path is already registered: ${nextPath}`,
          409
        );
      }
      isPathMissing = 0;
    }

    const nextName = parsed.data.name?.trim() ?? current.name;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `
        UPDATE repositories
        SET name = ?, root_path = ?, is_path_missing = ?, updated_at = ?
        WHERE id = ?
        `
      )
      .run(nextName, nextPath, isPathMissing, now, id);

    return this.getById(id);
  }

  /**
   * Hard delete inside SQLite only (cascades milestones, tasks, mappings, cache).
   * Never alters files on disk (BR-10, D-014).
   */
  delete(id: string): void {
    this.getById(id);
    this.db.prepare('DELETE FROM repositories WHERE id = ?').run(id);
  }

  listMappings(repositoryId: string): FolderMapping[] {
    this.getById(repositoryId);
    const rows = this.db
      .prepare(
        `
        SELECT * FROM folder_mappings
        WHERE repository_id = ?
        ORDER BY is_auto_detected DESC, category ASC, relative_path ASC
        `
      )
      .all(repositoryId) as MappingRow[];
    return rows.map(mapMapping);
  }

  replaceMappings(repositoryId: string, input: unknown): FolderMapping[] {
    this.getById(repositoryId);
    const parsed = UpdateFolderMappingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid folder mappings', 400, parsed.error.flatten());
    }

    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM folder_mappings WHERE repository_id = ?').run(repositoryId);
      const insert = this.db.prepare(`
        INSERT OR IGNORE INTO folder_mappings (id, repository_id, category, label, relative_path, is_auto_detected, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of parsed.data.mappings) {
        const trimmed = m.relative_path.trim();
        if (!trimmed) continue;
        let cleanRel: string;
        if (trimmed === '.') {
          cleanRel = '.';
        } else if (isAbsolute(trimmed)) {
          cleanRel = normalize(trimmed).replace(/[\\/]+$/, '') || '/';
        } else {
          cleanRel = trimmed.replace(/^[\\/]+|[\\/]+$/g, '');
        }
        if (!cleanRel) continue;
        insert.run(nanoid(), repositoryId, m.category, m.label, cleanRel, m.is_auto_detected ? 1 : 0, now, now);
      }
    });
    tx();

    return this.listMappings(repositoryId);
  }

  listCachedFiles(repositoryId: string, opts?: { category?: string; search?: string }): CachedFile[] {
    this.getById(repositoryId);
    const clauses = ['repository_id = ?'];
    const params: unknown[] = [repositoryId];

    if (opts?.category && opts.category !== 'all') {
      clauses.push('category = ?');
      params.push(opts.category);
    }
    if (opts?.search && opts.search.trim().length > 0) {
      clauses.push('(relative_path LIKE ? OR file_name LIKE ?)');
      const pattern = `%${opts.search.trim()}%`;
      params.push(pattern, pattern);
    }

    const rows = this.db
      .prepare(
        `
        SELECT * FROM repo_files_cache
        WHERE ${clauses.join(' AND ')}
        ORDER BY is_directory DESC, relative_path ASC
        `
      )
      .all(...params) as FileCacheRow[];

    return rows.map((r) => ({
      id: r.id,
      repository_id: r.repository_id,
      category: r.category,
      relative_path: r.relative_path,
      file_name: r.file_name,
      is_directory: Boolean(r.is_directory),
      size_bytes: r.size_bytes,
      depth: r.depth,
      updated_at: r.updated_at,
    }));
  }
}
