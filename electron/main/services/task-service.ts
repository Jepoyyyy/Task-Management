import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import {
  CreateTaskSchema,
  DomainError,
  ERROR_CODES,
  UpdateTaskSchema,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
  type TaskWithRepoBadge,
} from '@shared/contracts';
import { codingTargetExists, normalizeTaskTitle, resolveCodingTargetPath } from '../utils/path-utils';
import type { MilestoneService } from './milestone-service';
import type { RepoService } from './repo-service';

interface TaskRow {
  id: string;
  repository_id: string;
  milestone_id: string;
  task_index: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  task_type: TaskType;
  target_path: string | null;
  folder_category: string | null;
  linked_files_json: string;
  priority: TaskPriority | null;
  due_date: string | null;
  source_kind: 'manual' | 'markdown_scan';
  source_file: string | null;
  normalized_title: string | null;
  is_source_removed: number;
  is_target_missing: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface TaskWithBadgeRow extends TaskRow {
  repository_name: string;
  milestone_title: string;
}

function parseLinkedFiles(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    repository_id: row.repository_id,
    milestone_id: row.milestone_id,
    task_index: row.task_index,
    title: row.title,
    description: row.description,
    status: row.status,
    task_type: row.task_type,
    target_path: row.target_path,
    folder_category: row.folder_category,
    linked_files: parseLinkedFiles(row.linked_files_json),
    priority: row.priority,
    due_date: row.due_date,
    source_kind: row.source_kind,
    source_file: row.source_file,
    normalized_title: row.normalized_title,
    is_source_removed: Boolean(row.is_source_removed),
    is_target_missing: Boolean(row.is_target_missing),
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface TaskListFilters {
  repository_id?: string;
  milestone_id?: string;
  status?: TaskStatus;
  task_type?: TaskType;
  priority?: TaskPriority;
  search?: string;
}

export class TaskService {
  constructor(
    private readonly db: Database.Database,
    private readonly repoService: RepoService,
    private readonly milestoneService: MilestoneService
  ) {}

  list(filters?: TaskListFilters): TaskWithRepoBadge[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filters?.repository_id) {
      clauses.push('t.repository_id = ?');
      params.push(filters.repository_id);
    }
    if (filters?.milestone_id) {
      clauses.push('t.milestone_id = ?');
      params.push(filters.milestone_id);
    }
    if (filters?.status) {
      clauses.push('t.status = ?');
      params.push(filters.status);
    }
    if (filters?.task_type) {
      clauses.push('t.task_type = ?');
      params.push(filters.task_type);
    }
    if (filters?.priority) {
      clauses.push('t.priority = ?');
      params.push(filters.priority);
    }
    if (filters?.search && filters.search.trim().length > 0) {
      clauses.push('(t.title LIKE ? OR t.target_path LIKE ? OR t.task_index LIKE ? OR t.description LIKE ?)');
      const pat = `%${filters.search.trim()}%`;
      params.push(pat, pat, pat, pat);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `
        SELECT t.*, r.name AS repository_name, m.title AS milestone_title
        FROM tasks t
        INNER JOIN repositories r ON r.id = t.repository_id
        INNER JOIN milestones m ON m.id = t.milestone_id
        ${where}
        ORDER BY t.sort_order ASC, t.created_at DESC
        `
      )
      .all(...params) as TaskWithBadgeRow[];

    return rows.map((row) => ({
      ...mapTask(row),
      repository_name: row.repository_name,
      milestone_title: row.milestone_title,
    }));
  }

  getById(id: string): Task {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Task '${id}' not found`, 404);
    }
    return mapTask(row);
  }

  create(input: unknown): Task {
    const parsed = CreateTaskSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid task input', 400, parsed.error.flatten());
    }

    const repo = this.repoService.getById(parsed.data.repository_id);
    const milestone = parsed.data.milestone_id
      ? this.milestoneService.getById(parsed.data.milestone_id)
      : this.milestoneService.ensureDefaultGeneral(repo.id);

    if (milestone.repository_id !== repo.id) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Milestone does not belong to selected repository', 400);
    }

    let targetPath: string | null = null;
    let folderCategory: string | null = null;

    if (parsed.data.task_type === 'coding') {
      targetPath = parsed.data.target_path!.trim();
      // Strict disk existence check for Coding tasks (BR-08, D-016)
      if (!codingTargetExists(repo.root_path, targetPath)) {
        const resolved = resolveCodingTargetPath(repo.root_path, targetPath);
        throw new DomainError(
          ERROR_CODES.CODING_PATH_NOT_FOUND,
          `Coding target_path does not exist on disk: ${resolved}`,
          400,
          { resolved_path: resolved }
        );
      }
      folderCategory = parsed.data.folder_category ?? 'code_repo';
    } else {
      folderCategory = parsed.data.folder_category ?? 'documentation';
      targetPath = parsed.data.target_path?.trim() || null;
    }

    const id = nanoid();
    const now = new Date().toISOString();
    const taskIndex = parsed.data.task_index?.trim() || this.nextTaskIndex(milestone.id);

    this.db
      .prepare(
        `
        INSERT INTO tasks (
          id, repository_id, milestone_id, task_index, title, description, status, task_type,
          target_path, folder_category, linked_files_json, priority, due_date,
          source_kind, source_file, normalized_title, is_source_removed, is_target_missing,
          sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?, 0, 0, 0, ?, ?)
        `
      )
      .run(
        id,
        repo.id,
        milestone.id,
        taskIndex,
        parsed.data.title,
        parsed.data.description,
        parsed.data.status,
        parsed.data.task_type,
        targetPath,
        folderCategory,
        JSON.stringify(parsed.data.linked_files),
        parsed.data.priority ?? null,
        parsed.data.due_date ?? null,
        normalizeTaskTitle(parsed.data.title),
        now,
        now
      );

    return this.getById(id);
  }

  update(id: string, input: unknown): Task {
    const current = this.getById(id);
    const parsed = UpdateTaskSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid task update', 400, parsed.error.flatten());
    }

    const repo = this.repoService.getById(current.repository_id);
    const nextType = parsed.data.task_type ?? current.task_type;
    const nextTargetPath =
      parsed.data.target_path !== undefined ? parsed.data.target_path : current.target_path;
    let isTargetMissing = current.is_target_missing ? 1 : 0;

    if (nextType === 'coding' && (parsed.data.target_path !== undefined || parsed.data.task_type === 'coding')) {
      if (!nextTargetPath || !nextTargetPath.trim()) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Target path is required for Coding tasks', 400);
      }
      if (!codingTargetExists(repo.root_path, nextTargetPath)) {
        const resolved = resolveCodingTargetPath(repo.root_path, nextTargetPath);
        throw new DomainError(
          ERROR_CODES.CODING_PATH_NOT_FOUND,
          `Coding target_path does not exist on disk: ${resolved}`,
          400,
          { resolved_path: resolved }
        );
      }
      isTargetMissing = 0;
    }

    const nextMilestoneId = parsed.data.milestone_id ?? current.milestone_id;
    if (nextMilestoneId !== current.milestone_id) {
      const ms = this.milestoneService.getById(nextMilestoneId);
      if (ms.repository_id !== current.repository_id) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Milestone belongs to a different repository', 400);
      }
    }

    const nextTitle = parsed.data.title ?? current.title;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `
        UPDATE tasks
        SET milestone_id = ?, task_index = ?, title = ?, description = ?, status = ?, task_type = ?,
            target_path = ?, folder_category = ?, linked_files_json = ?, priority = ?, due_date = ?,
            normalized_title = ?, is_target_missing = ?, sort_order = ?, updated_at = ?
        WHERE id = ?
        `
      )
      .run(
        nextMilestoneId,
        parsed.data.task_index !== undefined ? parsed.data.task_index : current.task_index,
        nextTitle,
        parsed.data.description ?? current.description,
        parsed.data.status ?? current.status,
        nextType,
        nextTargetPath,
        parsed.data.folder_category !== undefined ? parsed.data.folder_category : current.folder_category,
        parsed.data.linked_files !== undefined
          ? JSON.stringify(parsed.data.linked_files)
          : JSON.stringify(current.linked_files),
        parsed.data.priority !== undefined ? parsed.data.priority : current.priority,
        parsed.data.due_date !== undefined ? parsed.data.due_date : current.due_date,
        current.source_kind === 'markdown_scan' ? current.normalized_title : normalizeTaskTitle(nextTitle),
        isTargetMissing,
        parsed.data.sort_order ?? current.sort_order,
        now,
        id
      );

    return this.getById(id);
  }

  markManyDone(taskIds: string[], milestoneId?: string): string[] {
    if (taskIds.length === 0) return [];
    const now = new Date().toISOString();
    const updated: string[] = [];
    const stmt = milestoneId
      ? this.db.prepare("UPDATE tasks SET status = 'done', updated_at = ? WHERE id = ? AND milestone_id = ?")
      : this.db.prepare("UPDATE tasks SET status = 'done', updated_at = ? WHERE id = ?");
    const tx = this.db.transaction(() => {
      for (const tid of taskIds) {
        const res = milestoneId ? stmt.run(now, tid, milestoneId) : stmt.run(now, tid);
        if (res.changes > 0) updated.push(tid);
      }
    });
    tx();
    return updated;
  }

  delete(id: string): void {
    this.getById(id);
    this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  }

  private nextTaskIndex(milestoneId: string): string {
    const rows = this.db
      .prepare('SELECT task_index FROM tasks WHERE milestone_id = ? AND task_index IS NOT NULL')
      .all(milestoneId) as Array<{ task_index: string }>;
    let maxNum = 0;
    for (const row of rows) {
      const m = /^T-(\d+)$/i.exec(row.task_index.trim());
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    const nextNum = Math.max(1, maxNum + 1);
    return `T-${String(nextNum).padStart(2, '0')}`;
  }
}
