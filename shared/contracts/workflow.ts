import { z } from 'zod';

export const CreateWorkflowStageSchema = z.object({
  stage_key: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Stage key must be kebab-case'),
  name: z.string().trim().min(1).max(80),
  skill_command: z.string().trim().min(1).max(240),
  artifact_filename: z.string().trim().min(1).max(160),
  is_enabled: z.boolean().optional().default(true),
});

export const UpdateWorkflowStageSchema = z.object({
  stage_key: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  name: z.string().trim().min(1).max(80).optional(),
  skill_command: z.string().trim().min(1).max(240).optional(),
  artifact_filename: z.string().trim().min(1).max(160).optional(),
  is_enabled: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
});

export const ReorderWorkflowStagesSchema = z.object({
  ordered_ids: z.array(z.string().trim().min(1)).min(1),
});

export const CompleteWorkflowSessionSchema = z.object({
  status: z.enum(['completed', 'failed']).optional().default('completed'),
  summary: z.string().max(2000).optional(),
  artifacts: z.array(z.string()).optional(),
});

export interface WorkflowStage {
  id: string;
  stage_key: string;
  name: string;
  skill_command: string;
  artifact_filename: string;
  sort_order: number;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface MilestoneStageStatus extends WorkflowStage {
  resolved_command: string;
  expected_artifact_path: string;
  artifact_exists: boolean;
  status: 'artifact_found' | 'ready' | 'not_started';
  source?: 'global' | 'milestone';
}

export interface MilestoneWorkflowConfig {
  milestone_id: string;
  is_overridden: boolean;
  stages: WorkflowStage[];
}

export interface WorkflowSession {
  id: string;
  repository_id: string;
  milestone_id: string;
  stage_id: string;
  cli_binary: string;
  status: 'running' | 'completed' | 'failed' | 'closed_manual';
  exit_code: number | null;
  started_at: string;
  ended_at: string | null;
}

export interface StartWorkflowSessionInput {
  repositoryId: string;
  milestoneId: string;
  stageId: string;
}
