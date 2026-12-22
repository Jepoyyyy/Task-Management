import { z } from 'zod';

export const FOLDER_CATEGORIES = [
  'assets',
  'workflows',
  'documentation',
  'code_repo',
  'agents',
  'custom',
] as const;

export type FolderCategory = (typeof FOLDER_CATEGORIES)[number];

export const FolderCategorySchema = z.enum(FOLDER_CATEGORIES);

export const CreateRepositorySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  root_path: z.string().trim().min(1, 'Repository path is required'),
});

export const UpdateRepositorySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  root_path: z.string().trim().min(1).optional(),
});

export const FolderMappingInputSchema = z.object({
  category: FolderCategorySchema,
  label: z.string().trim().min(1).max(80),
  relative_path: z.string().trim().min(1),
  is_auto_detected: z.boolean().optional().default(false),
});

export const UpdateFolderMappingsSchema = z.object({
  mappings: z.array(FolderMappingInputSchema),
});

export interface Repository {
  id: string;
  name: string;
  root_path: string;
  is_path_missing: boolean;
  last_scanned_at: string | null;
  last_scan_skipped_count: number;
  created_at: string;
  updated_at: string;
}

export interface RepositorySummary extends Repository {
  task_count: number;
  done_task_count: number;
  milestone_count: number;
  has_active_pty?: boolean;
}

export interface FolderMapping {
  id: string;
  repository_id: string;
  category: FolderCategory;
  label: string;
  relative_path: string;
  is_auto_detected: boolean;
  created_at: string;
  updated_at: string;
}

export interface CachedFile {
  id: string;
  repository_id: string;
  category: string;
  relative_path: string;
  file_name: string;
  is_directory: boolean;
  size_bytes: number;
  depth: number;
  updated_at: string;
}

export interface ScanResult {
  repository_id: string;
  status: 'ok' | 'missing_path';
  files_indexed: number;
  markdown_files_scanned: number;
  tasks_inserted: number;
  tasks_marked_source_removed: number;
  tasks_marked_target_missing: number;
  skipped_markdown_count: number;
  skipped_files: string[];
  duration_ms: number;
}
