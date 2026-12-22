import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';

export const DEFAULT_WORKFLOW_STAGES = [
  {
    stage_key: 'discover',
    name: 'Discover',
    skill_command: '/rtm-discover {{slug}}',
    artifact_filename: '01-discovery-log.md',
    sort_order: 1,
  },
  {
    stage_key: 'business-flow',
    name: 'Business Flow',
    skill_command: '/rtm-business-flow {{slug}}',
    artifact_filename: '02-spec.md',
    sort_order: 2,
  },
  {
    stage_key: 'architect',
    name: 'Architect',
    skill_command: '/rtm-architect {{slug}}',
    artifact_filename: '03-architecture.md',
    sort_order: 3,
  },
  {
    stage_key: 'mockup',
    name: 'Mockup (FigCraft)',
    skill_command: '/rtm-mockup {{slug}}',
    artifact_filename: 'mockup/{{slug}}.figcraft',
    sort_order: 4,
  },
  {
    stage_key: 'project-task',
    name: 'Project Task',
    skill_command: '/rtm-project-task {{slug}}',
    artifact_filename: '04-tasks.md',
    sort_order: 5,
  },
  {
    stage_key: 'build',
    name: 'Build',
    skill_command: '/rtm-build {{slug}}',
    artifact_filename: '04-tasks.md',
    sort_order: 6,
  },
  {
    stage_key: 'verify',
    name: 'Verify',
    skill_command: '/rtm-verify {{slug}}',
    artifact_filename: '05-verify-report.md',
    sort_order: 7,
  },
  {
    stage_key: 'ship',
    name: 'Ship',
    skill_command: '/rtm-ship {{slug}}',
    artifact_filename: '06-ship-summary.md',
    sort_order: 8,
  },
] as const;

export const DEFAULT_SETTINGS: Record<string, string> = {
  cli_binary_path: '/home/jepoy/.local/bin/agy',
  api_port: '43123',
};

export function seedDefaults(db: Database.Database): void {
  const now = new Date().toISOString();

  const stageCount = (
    db.prepare('SELECT COUNT(*) as count FROM workflow_stages').get() as { count: number }
  ).count;

  if (stageCount === 0) {
    const insertStage = db.prepare(`
      INSERT INTO workflow_stages (
        id, stage_key, name, skill_command, artifact_filename, sort_order, is_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const tx = db.transaction(() => {
      for (const s of DEFAULT_WORKFLOW_STAGES) {
        insertStage.run(
          nanoid(),
          s.stage_key,
          s.name,
          s.skill_command,
          s.artifact_filename,
          s.sort_order,
          now,
          now
        );
      }
    });
    tx();
  }

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
  `);
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value, now);
  }
}
