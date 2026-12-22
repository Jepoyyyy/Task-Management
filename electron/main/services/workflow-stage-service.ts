import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import {
  CreateWorkflowStageSchema,
  DomainError,
  ERROR_CODES,
  ReorderWorkflowStagesSchema,
  UpdateWorkflowStageSchema,
  type WorkflowStage,
} from '@shared/contracts';

interface StageRow {
  id: string;
  stage_key: string;
  name: string;
  skill_command: string;
  artifact_filename: string;
  sort_order: number;
  is_enabled: number;
  created_at: string;
  updated_at: string;
}

function mapStage(row: StageRow): WorkflowStage {
  return {
    id: row.id,
    stage_key: row.stage_key,
    name: row.name,
    skill_command: row.skill_command,
    artifact_filename: row.artifact_filename,
    sort_order: row.sort_order,
    is_enabled: Boolean(row.is_enabled),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export class WorkflowStageService {
  constructor(private readonly db: Database.Database) {}

  list(): WorkflowStage[] {
    const rows = this.db
      .prepare('SELECT * FROM workflow_stages ORDER BY sort_order ASC, created_at ASC')
      .all() as StageRow[];
    return rows.map(mapStage);
  }

  getById(id: string): WorkflowStage {
    const row = this.db.prepare('SELECT * FROM workflow_stages WHERE id = ?').get(id) as StageRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Workflow stage '${id}' not found`, 404);
    }
    return mapStage(row);
  }

  create(input: unknown): WorkflowStage {
    const parsed = CreateWorkflowStageSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid workflow stage input', 400, parsed.error.flatten());
    }

    const dup = this.db
      .prepare('SELECT id FROM workflow_stages WHERE stage_key = ?')
      .get(parsed.data.stage_key) as { id: string } | undefined;
    if (dup) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `Stage key '${parsed.data.stage_key}' already exists`,
        409
      );
    }

    const maxOrder = (
      this.db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM workflow_stages').get() as {
        max_order: number;
      }
    ).max_order;

    const id = nanoid();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO workflow_stages (
          id, stage_key, name, skill_command, artifact_filename, sort_order, is_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(
        id,
        parsed.data.stage_key,
        parsed.data.name,
        parsed.data.skill_command,
        parsed.data.artifact_filename,
        maxOrder + 1,
        parsed.data.is_enabled ? 1 : 0,
        now,
        now
      );

    return this.getById(id);
  }

  update(id: string, input: unknown): WorkflowStage {
    const current = this.getById(id);
    const parsed = UpdateWorkflowStageSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid workflow stage update', 400, parsed.error.flatten());
    }

    const nextKey = parsed.data.stage_key ?? current.stage_key;
    if (nextKey !== current.stage_key) {
      const dup = this.db
        .prepare('SELECT id FROM workflow_stages WHERE stage_key = ? AND id != ?')
        .get(nextKey, id) as { id: string } | undefined;
      if (dup) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, `Stage key '${nextKey}' already exists`, 409);
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE workflow_stages
        SET stage_key = ?, name = ?, skill_command = ?, artifact_filename = ?,
            sort_order = ?, is_enabled = ?, updated_at = ?
        WHERE id = ?
        `
      )
      .run(
        nextKey,
        parsed.data.name ?? current.name,
        parsed.data.skill_command ?? current.skill_command,
        parsed.data.artifact_filename ?? current.artifact_filename,
        parsed.data.sort_order ?? current.sort_order,
        parsed.data.is_enabled !== undefined ? (parsed.data.is_enabled ? 1 : 0) : current.is_enabled ? 1 : 0,
        now,
        id
      );

    return this.getById(id);
  }

  reorder(input: unknown): WorkflowStage[] {
    const parsed = ReorderWorkflowStagesSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid reorder payload', 400, parsed.error.flatten());
    }

    const now = new Date().toISOString();
    const stmt = this.db.prepare('UPDATE workflow_stages SET sort_order = ?, updated_at = ? WHERE id = ?');
    const tx = this.db.transaction(() => {
      parsed.data.ordered_ids.forEach((stageId, index) => {
        stmt.run(index + 1, now, stageId);
      });
    });
    tx();

    return this.list();
  }

  delete(id: string): void {
    this.getById(id);
    this.db.prepare('DELETE FROM workflow_stages WHERE id = ?').run(id);
  }
}
