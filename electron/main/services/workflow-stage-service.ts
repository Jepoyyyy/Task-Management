import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import {
  CreateWorkflowStageSchema,
  DomainError,
  ERROR_CODES,
  ReorderWorkflowStagesSchema,
  UpdateWorkflowStageSchema,
  type MilestoneWorkflowConfig,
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

interface MilestoneStageRow extends StageRow {
  milestone_id: string;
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

  private assertMilestoneExists(milestoneId: string): void {
    const row = this.db.prepare('SELECT id FROM milestones WHERE id = ?').get(milestoneId) as
      | { id: string }
      | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Milestone '${milestoneId}' not found`, 404);
    }
  }

  hasMilestoneOverride(milestoneId: string): boolean {
    const row = this.db
      .prepare('SELECT 1 FROM milestone_workflow_stages WHERE milestone_id = ? LIMIT 1')
      .get(milestoneId);
    return Boolean(row);
  }

  listEffectiveForMilestone(milestoneId: string): { isOverridden: boolean; stages: WorkflowStage[] } {
    this.assertMilestoneExists(milestoneId);
    const overrideRows = this.db
      .prepare(
        'SELECT * FROM milestone_workflow_stages WHERE milestone_id = ? ORDER BY sort_order ASC, created_at ASC'
      )
      .all(milestoneId) as MilestoneStageRow[];
    if (overrideRows.length > 0) {
      return { isOverridden: true, stages: overrideRows.map(mapStage) };
    }
    return { isOverridden: false, stages: this.list() };
  }

  getMilestoneConfig(milestoneId: string): MilestoneWorkflowConfig {
    const { isOverridden, stages } = this.listEffectiveForMilestone(milestoneId);
    return {
      milestone_id: milestoneId,
      is_overridden: isOverridden,
      stages,
    };
  }

  getEffectiveStageById(milestoneId: string, stageId: string): WorkflowStage {
    this.assertMilestoneExists(milestoneId);
    const msRow = this.db
      .prepare('SELECT * FROM milestone_workflow_stages WHERE milestone_id = ? AND id = ?')
      .get(milestoneId, stageId) as MilestoneStageRow | undefined;
    if (msRow) return mapStage(msRow);
    return this.getById(stageId);
  }

  enableMilestoneOverride(milestoneId: string): MilestoneWorkflowConfig {
    this.assertMilestoneExists(milestoneId);
    if (this.hasMilestoneOverride(milestoneId)) {
      return this.getMilestoneConfig(milestoneId);
    }
    const globalStages = this.list();
    const now = new Date().toISOString();
    const insertStmt = this.db.prepare(`
      INSERT INTO milestone_workflow_stages (
        id, milestone_id, stage_key, name, skill_command, artifact_filename, sort_order, is_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const tx = this.db.transaction(() => {
      for (const s of globalStages) {
        insertStmt.run(
          nanoid(),
          milestoneId,
          s.stage_key,
          s.name,
          s.skill_command,
          s.artifact_filename,
          s.sort_order,
          s.is_enabled ? 1 : 0,
          now,
          now
        );
      }
    });
    tx();
    return this.getMilestoneConfig(milestoneId);
  }

  resetMilestoneOverride(milestoneId: string): MilestoneWorkflowConfig {
    this.assertMilestoneExists(milestoneId);
    this.db.prepare('DELETE FROM milestone_workflow_stages WHERE milestone_id = ?').run(milestoneId);
    return this.getMilestoneConfig(milestoneId);
  }

  createForMilestone(milestoneId: string, input: unknown): WorkflowStage {
    this.assertMilestoneExists(milestoneId);
    if (!this.hasMilestoneOverride(milestoneId)) {
      this.enableMilestoneOverride(milestoneId);
    }
    const parsed = CreateWorkflowStageSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid workflow stage input', 400, parsed.error.flatten());
    }

    const dup = this.db
      .prepare('SELECT id FROM milestone_workflow_stages WHERE milestone_id = ? AND stage_key = ?')
      .get(milestoneId, parsed.data.stage_key) as { id: string } | undefined;
    if (dup) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `Stage key '${parsed.data.stage_key}' already exists in this milestone`,
        409
      );
    }

    const maxOrder = (
      this.db
        .prepare(
          'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM milestone_workflow_stages WHERE milestone_id = ?'
        )
        .get(milestoneId) as { max_order: number }
    ).max_order;

    const id = nanoid();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO milestone_workflow_stages (
          id, milestone_id, stage_key, name, skill_command, artifact_filename, sort_order, is_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(
        id,
        milestoneId,
        parsed.data.stage_key,
        parsed.data.name,
        parsed.data.skill_command,
        parsed.data.artifact_filename,
        maxOrder + 1,
        parsed.data.is_enabled ? 1 : 0,
        now,
        now
      );

    return this.getMilestoneStageById(milestoneId, id);
  }

  private getMilestoneStageById(milestoneId: string, stageId: string): WorkflowStage {
    const row = this.db
      .prepare('SELECT * FROM milestone_workflow_stages WHERE milestone_id = ? AND id = ?')
      .get(milestoneId, stageId) as MilestoneStageRow | undefined;
    if (!row) {
      throw new DomainError(
        ERROR_CODES.NOT_FOUND,
        `Milestone workflow stage '${stageId}' not found`,
        404
      );
    }
    return mapStage(row);
  }

  updateForMilestone(milestoneId: string, stageId: string, input: unknown): WorkflowStage {
    this.assertMilestoneExists(milestoneId);
    const current = this.getMilestoneStageById(milestoneId, stageId);
    const parsed = UpdateWorkflowStageSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid workflow stage update', 400, parsed.error.flatten());
    }

    const nextKey = parsed.data.stage_key ?? current.stage_key;
    if (nextKey !== current.stage_key) {
      const dup = this.db
        .prepare('SELECT id FROM milestone_workflow_stages WHERE milestone_id = ? AND stage_key = ? AND id != ?')
        .get(milestoneId, nextKey, stageId) as { id: string } | undefined;
      if (dup) {
        throw new DomainError(
          ERROR_CODES.VALIDATION_ERROR,
          `Stage key '${nextKey}' already exists in this milestone`,
          409
        );
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE milestone_workflow_stages
        SET stage_key = ?, name = ?, skill_command = ?, artifact_filename = ?,
            sort_order = ?, is_enabled = ?, updated_at = ?
        WHERE milestone_id = ? AND id = ?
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
        milestoneId,
        stageId
      );

    return this.getMilestoneStageById(milestoneId, stageId);
  }

  reorderForMilestone(milestoneId: string, input: unknown): WorkflowStage[] {
    this.assertMilestoneExists(milestoneId);
    const parsed = ReorderWorkflowStagesSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid reorder payload', 400, parsed.error.flatten());
    }

    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      'UPDATE milestone_workflow_stages SET sort_order = ?, updated_at = ? WHERE milestone_id = ? AND id = ?'
    );
    const tx = this.db.transaction(() => {
      parsed.data.ordered_ids.forEach((stageId, index) => {
        stmt.run(index + 1, now, milestoneId, stageId);
      });
    });
    tx();

    return this.listEffectiveForMilestone(milestoneId).stages;
  }

  deleteForMilestone(milestoneId: string, stageId: string): void {
    this.assertMilestoneExists(milestoneId);
    this.getMilestoneStageById(milestoneId, stageId);
    this.db
      .prepare('DELETE FROM milestone_workflow_stages WHERE milestone_id = ? AND id = ?')
      .run(milestoneId, stageId);
  }
}
