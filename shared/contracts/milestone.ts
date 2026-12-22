import { z } from 'zod';

export const MILESTONE_TYPES = ['workflow', 'quick'] as const;
export type MilestoneType = (typeof MILESTONE_TYPES)[number];

export const MilestoneTypeSchema = z.enum(MILESTONE_TYPES);

export const SlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be kebab-case (lowercase letters, numbers, hyphens)');

export const CreateMilestoneSchema = z.object({
  repository_id: z.string().trim().min(1),
  title: z.string().trim().min(1, 'Milestone title is required').max(140),
  slug: SlugSchema.optional(),
  milestone_type: MilestoneTypeSchema.default('workflow'),
  description: z.string().max(2000).optional().default(''),
});

export const UpdateMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  slug: SlugSchema.optional(),
  milestone_type: MilestoneTypeSchema.optional(),
  description: z.string().max(2000).optional(),
});

export interface Milestone {
  id: string;
  repository_id: string;
  title: string;
  slug: string;
  milestone_type: MilestoneType;
  description: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface MilestoneWithProgress extends Milestone {
  total_tasks: number;
  done_tasks: number;
  progress_pct: number;
  derived_status: 'active' | 'completed';
}
