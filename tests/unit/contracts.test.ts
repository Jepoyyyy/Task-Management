import { describe, expect, it } from 'vitest';
import {
  CreateMilestoneSchema,
  CreateRepositorySchema,
  CreateTaskSchema,
  CreateWorkflowStageSchema,
  GitCommitRequestSchema,
  UpdateSettingsSchema,
} from '@shared/contracts';

describe('shared Zod contracts', () => {
  it('validates repository creation and rejects blank paths', () => {
    expect(CreateRepositorySchema.safeParse({ root_path: '/tmp/repo' }).success).toBe(true);
    expect(CreateRepositorySchema.safeParse({ root_path: '   ' }).success).toBe(false);
  });

  it('enforces task title bounds (1-200) and coding/non-coding target requirements', () => {
    expect(
      CreateTaskSchema.safeParse({
        repository_id: 'repo1',
        title: 'Build scanner',
        task_type: 'coding',
        target_path: 'src/scanner.ts',
      }).success
    ).toBe(true);

    // Coding task without target_path fails
    expect(
      CreateTaskSchema.safeParse({
        repository_id: 'repo1',
        title: 'Missing path',
        task_type: 'coding',
      }).success
    ).toBe(false);

    // Non-coding task requires folder_category
    expect(
      CreateTaskSchema.safeParse({
        repository_id: 'repo1',
        title: 'Write docs',
        task_type: 'non_coding',
        folder_category: 'documentation',
      }).success
    ).toBe(true);

    expect(
      CreateTaskSchema.safeParse({
        repository_id: 'repo1',
        title: 'Write docs',
        task_type: 'non_coding',
      }).success
    ).toBe(false);

    // Title > 200 fails
    expect(
      CreateTaskSchema.safeParse({
        repository_id: 'repo1',
        title: 'a'.repeat(201),
        task_type: 'coding',
        target_path: 'src/a.ts',
      }).success
    ).toBe(false);
  });

  it('validates milestone kebab-case slug and workflow stage keys', () => {
    expect(
      CreateMilestoneSchema.safeParse({
        repository_id: 'repo1',
        title: 'Auth Flow',
        slug: 'auth-flow',
        milestone_type: 'workflow',
      }).success
    ).toBe(true);

    expect(
      CreateMilestoneSchema.safeParse({
        repository_id: 'repo1',
        title: 'Bad Slug',
        slug: 'Bad Slug!',
      }).success
    ).toBe(false);

    expect(
      CreateWorkflowStageSchema.safeParse({
        stage_key: 'discover',
        name: 'Discover',
        skill_command: '/rtm-discover {{slug}}',
        artifact_filename: '01-discovery-log.md',
      }).success
    ).toBe(true);
  });

  it('validates git commit request and settings port range', () => {
    expect(
      GitCommitRequestSchema.safeParse({
        git_root: '/tmp/repo',
        files: ['src/a.ts'],
        message: 'feat: add file',
      }).success
    ).toBe(true);

    expect(
      GitCommitRequestSchema.safeParse({
        git_root: '/tmp/repo',
        files: [],
        message: 'feat: empty',
      }).success
    ).toBe(false);

    expect(UpdateSettingsSchema.safeParse({ api_port: 43123 }).success).toBe(true);
    expect(UpdateSettingsSchema.safeParse({ api_port: 80 }).success).toBe(false);
  });
});
