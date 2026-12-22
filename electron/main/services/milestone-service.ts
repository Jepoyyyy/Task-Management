import type Database from 'better-sqlite3';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { nanoid } from 'nanoid';
import {
  CreateMilestoneSchema,
  DomainError,
  ERROR_CODES,
  UpdateMilestoneSchema,
  type MilestoneStageStatus,
  type MilestoneType,
  type MilestoneWithProgress,
} from '@shared/contracts';
import { toKebabSlug } from '../utils/path-utils';
import type { RepoService } from './repo-service';
import type { WorkflowStageService } from './workflow-stage-service';

interface MilestoneRow {
  id: string;
  repository_id: string;
  title: string;
  slug: string;
  milestone_type: MilestoneType;
  description: string;
  is_default: number;
  created_at: string;
  updated_at: string;
  total_tasks: number;
  done_tasks: number;
}

function mapMilestone(row: MilestoneRow): MilestoneWithProgress {
  const total = row.total_tasks ?? 0;
  const done = row.done_tasks ?? 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const derivedStatus = total > 0 && done === total ? 'completed' : 'active';
  return {
    id: row.id,
    repository_id: row.repository_id,
    title: row.title,
    slug: row.slug,
    milestone_type: row.milestone_type,
    description: row.description,
    is_default: Boolean(row.is_default),
    created_at: row.created_at,
    updated_at: row.updated_at,
    total_tasks: total,
    done_tasks: done,
    progress_pct: pct,
    derived_status: derivedStatus,
  };
}

const SELECT_WITH_PROGRESS = `
  SELECT m.*,
    (SELECT COUNT(*) FROM tasks t WHERE t.milestone_id = m.id) AS total_tasks,
    (SELECT COUNT(*) FROM tasks t WHERE t.milestone_id = m.id AND t.status = 'done') AS done_tasks
  FROM milestones m
`;

export class MilestoneService {
  constructor(
    private readonly db: Database.Database,
    private readonly repoService: RepoService,
    private readonly workflowStageService: WorkflowStageService
  ) {}

  list(repositoryId?: string): MilestoneWithProgress[] {
    if (repositoryId) {
      this.repoService.getById(repositoryId);
      const rows = this.db
        .prepare(`${SELECT_WITH_PROGRESS} WHERE m.repository_id = ? ORDER BY m.is_default ASC, m.created_at DESC`)
        .all(repositoryId) as MilestoneRow[];
      return rows.map(mapMilestone);
    }
    const rows = this.db
      .prepare(`${SELECT_WITH_PROGRESS} ORDER BY m.is_default ASC, m.created_at DESC`)
      .all() as MilestoneRow[];
    return rows.map(mapMilestone);
  }

  getById(id: string): MilestoneWithProgress {
    const row = this.db.prepare(`${SELECT_WITH_PROGRESS} WHERE m.id = ?`).get(id) as MilestoneRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Milestone '${id}' not found`, 404);
    }
    return mapMilestone(row);
  }

  ensureDefaultGeneral(repositoryId: string): MilestoneWithProgress {
    this.repoService.getById(repositoryId);
    const existing = this.db
      .prepare(`${SELECT_WITH_PROGRESS} WHERE m.repository_id = ? AND (m.is_default = 1 OR m.slug = 'general') LIMIT 1`)
      .get(repositoryId) as MilestoneRow | undefined;
    if (existing) {
      return mapMilestone(existing);
    }

    const id = nanoid();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO milestones (id, repository_id, title, slug, milestone_type, description, is_default, created_at, updated_at)
        VALUES (?, ?, 'General', 'general', 'quick', 'Default fallback milestone', 1, ?, ?)
        `
      )
      .run(id, repositoryId, now, now);
    return this.getById(id);
  }

  findOrCreateBySlug(
    repositoryId: string,
    slugInput: string,
    opts?: { title?: string; milestoneType?: MilestoneType }
  ): MilestoneWithProgress {
    const slug = toKebabSlug(slugInput);
    const existing = this.db
      .prepare(`${SELECT_WITH_PROGRESS} WHERE m.repository_id = ? AND m.slug = ?`)
      .get(repositoryId, slug) as MilestoneRow | undefined;
    if (existing) {
      return mapMilestone(existing);
    }

    const id = nanoid();
    const now = new Date().toISOString();
    const title = opts?.title?.trim() || slug;
    const type = opts?.milestoneType ?? 'workflow';

    this.db
      .prepare(
        `
        INSERT INTO milestones (id, repository_id, title, slug, milestone_type, description, is_default, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, '', 0, ?, ?)
        `
      )
      .run(id, repositoryId, title, slug, type, now, now);
    return this.getById(id);
  }

  create(input: unknown): MilestoneWithProgress {
    const parsed = CreateMilestoneSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid milestone input', 400, parsed.error.flatten());
    }
    this.repoService.getById(parsed.data.repository_id);

    const baseSlug = parsed.data.slug ?? toKebabSlug(parsed.data.title);
    const duplicate = this.db
      .prepare('SELECT id FROM milestones WHERE repository_id = ? AND slug = ?')
      .get(parsed.data.repository_id, baseSlug) as { id: string } | undefined;
    if (duplicate) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `Milestone slug '${baseSlug}' already exists in this repository`,
        409
      );
    }

    const id = nanoid();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO milestones (id, repository_id, title, slug, milestone_type, description, is_default, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
        `
      )
      .run(
        id,
        parsed.data.repository_id,
        parsed.data.title,
        baseSlug,
        parsed.data.milestone_type,
        parsed.data.description,
        now,
        now
      );

    return this.getById(id);
  }

  update(id: string, input: unknown): MilestoneWithProgress {
    const current = this.getById(id);
    const parsed = UpdateMilestoneSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid milestone update', 400, parsed.error.flatten());
    }

    const nextSlug = parsed.data.slug ?? current.slug;
    if (nextSlug !== current.slug) {
      const dup = this.db
        .prepare('SELECT id FROM milestones WHERE repository_id = ? AND slug = ? AND id != ?')
        .get(current.repository_id, nextSlug, id) as { id: string } | undefined;
      if (dup) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, `Milestone slug '${nextSlug}' already exists`, 409);
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE milestones
        SET title = ?, slug = ?, milestone_type = ?, description = ?, updated_at = ?
        WHERE id = ?
        `
      )
      .run(
        parsed.data.title ?? current.title,
        nextSlug,
        parsed.data.milestone_type ?? current.milestone_type,
        parsed.data.description ?? current.description,
        now,
        id
      );

    return this.getById(id);
  }

  delete(id: string): void {
    this.getById(id);
    this.db.prepare('DELETE FROM milestones WHERE id = ?').run(id);
  }

  getStageStatuses(milestoneId: string): MilestoneStageStatus[] {
    const milestone = this.getById(milestoneId);
    const repo = this.repoService.getById(milestone.repository_id);
    const { isOverridden, stages: effectiveStages } =
      this.workflowStageService.listEffectiveForMilestone(milestoneId);
    const stages = effectiveStages.filter((s) => s.is_enabled);
    const source: MilestoneStageStatus['source'] = isOverridden ? 'milestone' : 'global';

    let firstMissingSeen = false;
    const completedSessionStmt = this.db.prepare(
      "SELECT 1 FROM workflow_sessions WHERE milestone_id = ? AND stage_id = ? AND status = 'completed' LIMIT 1"
    );

    return stages.map((stage) => {
      const resolvedArtifact = stage.artifact_filename.replaceAll('{{slug}}', milestone.slug);
      const expectedRel = join('docs', 'workflows', milestone.slug, resolvedArtifact);
      const expectedAbs = join(repo.root_path, expectedRel);
      const artifactFileExists = existsSync(expectedAbs);

      let exists = artifactFileExists;
      // Both project-task and build default to 04-tasks.md; avoid marking Build complete before it runs (FR-08, AC-08)
      if (stage.stage_key === 'build' && stage.artifact_filename === '04-tasks.md') {
        const hasCompletedBuildSession = Boolean(completedSessionStmt.get(milestoneId, stage.id));
        let allChecklistTasksDone = false;
        if (artifactFileExists) {
          try {
            const content = readFileSync(expectedAbs, 'utf-8');
            const hasChecked = /- \[[xX]\]/.test(content);
            const hasUnchecked = /^\s*- \[ \]/m.test(content);
            allChecklistTasksDone = hasChecked && !hasUnchecked;
          } catch {
            allChecklistTasksDone = false;
          }
        }
        exists = hasCompletedBuildSession || allChecklistTasksDone;
      }

      let status: MilestoneStageStatus['status'];
      if (exists) {
        status = 'artifact_found';
      } else if (!firstMissingSeen) {
        firstMissingSeen = true;
        status = 'ready';
      } else {
        status = 'not_started';
      }

      return {
        ...stage,
        resolved_command: stage.skill_command.replaceAll('{{slug}}', milestone.slug),
        expected_artifact_path: expectedRel,
        artifact_exists: exists,
        status,
        source,
      };
    });
  }
}
