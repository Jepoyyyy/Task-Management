import { z } from 'zod';
import { FolderCategorySchema } from './repository';

export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TaskStatusSchema = z.enum(TASK_STATUSES);

export const TASK_TYPES = ['coding', 'non_coding'] as const;
export type TaskType = (typeof TASK_TYPES)[number];
export const TaskTypeSchema = z.enum(TASK_TYPES);

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TaskPrioritySchema = z.enum(TASK_PRIORITIES);

export const CreateTaskSchema = z
  .object({
    repository_id: z.string().trim().min(1),
    milestone_id: z.string().trim().min(1).optional(),
    task_index: z.string().trim().max(24).nullable().optional(),
    title: z.string().trim().min(1, 'Task title is required').max(200, 'Task title must be at most 200 characters'),
    description: z.string().max(5000).optional().default(''),
    status: TaskStatusSchema.optional().default('todo'),
    task_type: TaskTypeSchema,
    target_path: z.string().trim().nullable().optional(),
    folder_category: FolderCategorySchema.nullable().optional(),
    linked_files: z.array(z.string().trim().min(1)).optional().default([]),
    priority: TaskPrioritySchema.nullable().optional(),
    due_date: z.string().trim().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.task_type === 'coding' && (!val.target_path || val.target_path.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target_path'],
        message: 'Target path is required for Coding tasks',
      });
    }
    if (val.task_type === 'non_coding' && !val.folder_category) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['folder_category'],
        message: 'Folder category is required for Non-Coding tasks',
      });
    }
  });

export const UpdateTaskSchema = z.object({
  milestone_id: z.string().trim().min(1).optional(),
  task_index: z.string().trim().max(24).nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  status: TaskStatusSchema.optional(),
  task_type: TaskTypeSchema.optional(),
  target_path: z.string().trim().nullable().optional(),
  folder_category: FolderCategorySchema.nullable().optional(),
  linked_files: z.array(z.string().trim().min(1)).optional(),
  priority: TaskPrioritySchema.nullable().optional(),
  due_date: z.string().trim().nullable().optional(),
  sort_order: z.number().int().optional(),
});

export interface Task {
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
  linked_files: string[];
  priority: TaskPriority | null;
  due_date: string | null;
  source_kind: 'manual' | 'markdown_scan';
  source_file: string | null;
  normalized_title: string | null;
  is_source_removed: boolean;
  is_target_missing: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TaskWithRepoBadge extends Task {
  repository_name: string;
  milestone_title: string;
}
