import type Database from 'better-sqlite3';
import { promises as fs } from 'fs';
import { isAbsolute, join, relative } from 'path';
import { nanoid } from 'nanoid';
import {
  DomainError,
  ERROR_CODES,
  type FolderCategory,
  type ScanResult,
} from '@shared/contracts';
import { parseMarkdownChecklists, resolveMilestoneFromMarkdownPath } from '../utils/markdown-checklist';
import { codingTargetExists, isExistingDirectory } from '../utils/path-utils';
import type { MilestoneService } from './milestone-service';
import type { RepoService } from './repo-service';

export const SCAN_IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'target',
  '.next',
  '__pycache__',
  '.venv',
  'vendor',
]);

export const MAX_SCAN_DEPTH = 6;
export const MAX_MD_BYTES = 1_048_576; // 1 MB
export const MAX_CACHED_FILES = 5_000;

export const DEFAULT_CATEGORY_ALIASES: Record<
  Exclude<FolderCategory, 'custom'>,
  { label: string; aliases: string[] }
> = {
  workspace: { label: 'WorkSpace', aliases: ['src', 'app', 'code', 'packages', 'apps'] },
  docs: { label: 'docs', aliases: ['docs', 'documentation', 'doc', 'notes', 'docs/workflows'] },
};

interface WalkedEntry {
  relativePath: string;
  fileName: string;
  isDirectory: boolean;
  sizeBytes: number;
  depth: number;
}

interface ExistingMdTaskRow {
  id: string;
  source_file: string;
  normalized_title: string;
}

interface ExistingCodingTaskRow {
  id: string;
  target_path: string | null;
}

export class ScannerService {
  private readonly activeLocks = new Set<string>();

  constructor(
    private readonly db: Database.Database,
    private readonly repoService: RepoService,
    private readonly milestoneService: MilestoneService
  ) {}

  isScanning(repositoryId: string): boolean {
    return this.activeLocks.has(repositoryId);
  }

  async scanRepository(repositoryId: string): Promise<ScanResult> {
    const repo = this.repoService.getById(repositoryId);

    if (this.activeLocks.has(repositoryId)) {
      throw new DomainError(
        ERROR_CODES.SCAN_IN_PROGRESS,
        `Scan is already running for repository '${repo.name}'`,
        409
      );
    }

    this.activeLocks.add(repositoryId);
    const startedAt = Date.now();

    try {
      // Fail-safe missing root_path check (BR-11, D-020): keep SQLite data intact!
      if (!isExistingDirectory(repo.root_path)) {
        this.db
          .prepare('UPDATE repositories SET is_path_missing = 1, updated_at = ? WHERE id = ?')
          .run(new Date().toISOString(), repositoryId);
        return {
          repository_id: repositoryId,
          status: 'missing_path',
          files_indexed: 0,
          markdown_files_scanned: 0,
          tasks_inserted: 0,
          tasks_marked_source_removed: 0,
          tasks_marked_target_missing: 0,
          skipped_markdown_count: 0,
          skipped_files: [],
          duration_ms: Date.now() - startedAt,
        };
      }

      // 1. Async read-only walk within hard bounds (BR-04, BR-05)
      const entries = await this.walkReadOnly(repo.root_path);

      // 2. Preserve manual overrides (D-032) & auto-detect WorkSpace/docs only when not manually overridden
      const existingManualMappings = this.db
        .prepare('SELECT category, label, relative_path FROM folder_mappings WHERE repository_id = ? AND is_auto_detected = 0')
        .all(repositoryId) as Array<{ category: FolderCategory; label: string; relative_path: string }>;

      const manualCategories = new Set(existingManualMappings.map((m) => m.category));
      const dirSet = new Set(entries.filter((e) => e.isDirectory).map((e) => e.relativePath));
      const detectedMappings: Array<{ category: FolderCategory; label: string; relative_path: string; is_auto_detected: number }> = [];

      for (const [cat, spec] of Object.entries(DEFAULT_CATEGORY_ALIASES) as Array<
        [Exclude<FolderCategory, 'custom'>, { label: string; aliases: string[] }]
      >) {
        if (manualCategories.has(cat)) continue;
        for (const alias of spec.aliases) {
          if (dirSet.has(alias)) {
            detectedMappings.push({
              category: cat,
              label: spec.label,
              relative_path: alias,
              is_auto_detected: 1,
            });
          }
        }
      }

      // Index any external absolute folder overrides read-only within remaining MAX_CACHED_FILES budget
      const externalEntries: Array<WalkedEntry & { forcedCategory: FolderCategory }> = [];
      for (const m of existingManualMappings) {
        if (!isAbsolute(m.relative_path) || !isExistingDirectory(m.relative_path)) continue;
        const remaining = MAX_CACHED_FILES - entries.length - externalEntries.length;
        if (remaining <= 0) break;
        const walkedExt = await this.walkReadOnly(m.relative_path, remaining);
        for (const ext of walkedExt) {
          externalEntries.push({
            ...ext,
            relativePath: join(m.relative_path, ext.relativePath).replaceAll('\\', '/'),
            forcedCategory: m.category,
          });
        }
      }

      const allMappings = [
        ...existingManualMappings.map((m) => ({ ...m, is_auto_detected: 0 })),
        ...detectedMappings,
      ];
      // Sort longest relative_path first so nested mappings win; keep '.' root fallback last
      const sortedForMatch = [...allMappings].sort((a, b) => {
        if (a.relative_path === '.' && b.relative_path !== '.') return 1;
        if (b.relative_path === '.' && a.relative_path !== '.') return -1;
        return b.relative_path.length - a.relative_path.length;
      });

      const categorizePath = (relPath: string): string => {
        for (const m of sortedForMatch) {
          if (m.relative_path === '.') return m.category;
          if (isAbsolute(m.relative_path)) continue;
          if (relPath === m.relative_path || relPath.startsWith(`${m.relative_path}/`)) {
            return m.category;
          }
        }
        return 'uncategorized';
      };

      // 3. Parse .md files <= 1 MB (partial skip on error / > 1 MB, BR-05, BR-11)
      const mdEntries = entries.filter((e) => !e.isDirectory && e.fileName.toLowerCase().endsWith('.md'));
      const skippedFiles: string[] = [];
      const skippedSourceFiles = new Set<string>();
      const scannedChecklists: Array<{
        sourceFile: string;
        checked: boolean;
        taskIndex: string | null;
        title: string;
        normalizedTitle: string;
        category: string;
      }> = [];

      let markdownScannedCount = 0;
      for (const md of mdEntries) {
        if (md.sizeBytes > MAX_MD_BYTES) {
          skippedFiles.push(`${md.relativePath} (>1 MB)`);
          skippedSourceFiles.add(md.relativePath);
          continue;
        }
        try {
          const content = await fs.readFile(join(repo.root_path, md.relativePath), 'utf-8');
          markdownScannedCount++;
          const items = parseMarkdownChecklists(content);
          const cat = categorizePath(md.relativePath);
          for (const item of items) {
            scannedChecklists.push({
              sourceFile: md.relativePath,
              checked: item.checked,
              taskIndex: item.taskIndex,
              title: item.title,
              normalizedTitle: item.normalizedTitle,
              category: cat === 'uncategorized' ? 'docs' : cat,
            });
          }
        } catch {
          skippedFiles.push(`${md.relativePath} (unreadable)`);
          skippedSourceFiles.add(md.relativePath);
        }
      }

      // 4. Persist cache, mappings, SQLite-wins checklist upsert, and missing-path flags in 1 fast transaction
      const now = new Date().toISOString();
      let tasksInserted = 0;
      let tasksMarkedSourceRemoved = 0;
      let tasksMarkedTargetMissing = 0;

      const tx = this.db.transaction(() => {
        // Refresh auto-detected mappings without clobbering manual/custom mappings
        this.db.prepare('DELETE FROM folder_mappings WHERE repository_id = ? AND is_auto_detected = 1').run(repositoryId);
        const insertMap = this.db.prepare(`
          INSERT OR IGNORE INTO folder_mappings (id, repository_id, category, label, relative_path, is_auto_detected, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        `);
        for (const m of detectedMappings) {
          insertMap.run(nanoid(), repositoryId, m.category, m.label, m.relative_path, now, now);
        }

        // Refresh repo_files_cache
        this.db.prepare('DELETE FROM repo_files_cache WHERE repository_id = ?').run(repositoryId);
        const insertCache = this.db.prepare(`
          INSERT INTO repo_files_cache (id, repository_id, category, relative_path, file_name, is_directory, size_bytes, depth, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const e of entries) {
          insertCache.run(
            nanoid(),
            repositoryId,
            categorizePath(e.relativePath),
            e.relativePath,
            e.fileName,
            e.isDirectory ? 1 : 0,
            e.sizeBytes,
            e.depth,
            now
          );
        }
        for (const e of externalEntries) {
          insertCache.run(
            nanoid(),
            repositoryId,
            e.forcedCategory,
            e.relativePath,
            e.fileName,
            e.isDirectory ? 1 : 0,
            e.sizeBytes,
            e.depth,
            now
          );
        }

        // Load existing markdown-scanned tasks for dedup & source_removed tracking (BR-06)
        const existingMdRows = this.db
          .prepare("SELECT id, source_file, normalized_title FROM tasks WHERE repository_id = ? AND source_kind = 'markdown_scan'")
          .all(repositoryId) as ExistingMdTaskRow[];

        const existingKeyMap = new Map<string, string>();
        for (const row of existingMdRows) {
          existingKeyMap.set(`${row.source_file}\0${row.normalized_title}`, row.id);
        }

        const seenKeys = new Set<string>();
        const insertTaskStmt = this.db.prepare(`
          INSERT OR IGNORE INTO tasks (
            id, repository_id, milestone_id, task_index, title, description, status, task_type,
            target_path, folder_category, linked_files_json, priority, due_date,
            source_kind, source_file, normalized_title, is_source_removed, is_target_missing,
            sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, '', ?, 'non_coding', ?, ?, '[]', NULL, NULL, 'markdown_scan', ?, ?, 0, 0, 0, ?, ?)
        `);
        const restoreSourceStmt = this.db.prepare(
          'UPDATE tasks SET is_source_removed = 0, updated_at = ? WHERE id = ? AND is_source_removed = 1'
        );

        for (const item of scannedChecklists) {
          const dedupKey = `${item.sourceFile}\0${item.normalizedTitle}`;
          seenKeys.add(dedupKey);

          const existingId = existingKeyMap.get(dedupKey);
          if (existingId) {
            // SQLite ALWAYS wins: never overwrite status! Only clear is_source_removed if line came back.
            restoreSourceStmt.run(now, existingId);
            continue;
          }

          const msInfo = resolveMilestoneFromMarkdownPath(item.sourceFile);
          const ms = this.milestoneService.findOrCreateBySlug(repositoryId, msInfo.slug, {
            title: msInfo.title,
            milestoneType: msInfo.isWorkflow ? 'workflow' : 'quick',
          });

          const res = insertTaskStmt.run(
            nanoid(),
            repositoryId,
            ms.id,
            item.taskIndex,
            item.title,
            item.checked ? 'done' : 'todo',
            item.sourceFile,
            item.category,
            item.sourceFile,
            item.normalizedTitle,
            now,
            now
          );
          if (res.changes > 0) {
            tasksInserted++;
            existingKeyMap.set(dedupKey, 'inserted');
          }
        }

        // Flag disappeared checklist tasks as 'Source removed' without deleting (BR-06, D-020)
        // Skip rows from temporarily unreadable/>1 MB files and only count newly flagged rows.
        const markRemovedStmt = this.db.prepare(
          'UPDATE tasks SET is_source_removed = 1, updated_at = ? WHERE id = ? AND is_source_removed = 0'
        );
        for (const row of existingMdRows) {
          if (skippedSourceFiles.has(row.source_file)) continue;
          const key = `${row.source_file}\0${row.normalized_title}`;
          if (!seenKeys.has(key)) {
            const res = markRemovedStmt.run(now, row.id);
            if (res.changes > 0) {
              tasksMarkedSourceRemoved++;
            }
          }
        }

        // Verify Coding tasks target_path existence -> badge 'Target path missing' (BR-08, D-020)
        const codingRows = this.db
          .prepare("SELECT id, target_path FROM tasks WHERE repository_id = ? AND task_type = 'coding'")
          .all(repositoryId) as ExistingCodingTaskRow[];
        const updateTargetMissing = this.db.prepare(
          'UPDATE tasks SET is_target_missing = ?, updated_at = ? WHERE id = ?'
        );
        for (const row of codingRows) {
          const missing = !row.target_path || !codingTargetExists(repo.root_path, row.target_path);
          updateTargetMissing.run(missing ? 1 : 0, now, row.id);
          if (missing) tasksMarkedTargetMissing++;
        }

        // Update repository scan metadata
        this.db
          .prepare(
            `
            UPDATE repositories
            SET is_path_missing = 0, last_scanned_at = ?, last_scan_skipped_count = ?, updated_at = ?
            WHERE id = ?
            `
          )
          .run(now, skippedFiles.length, now, repositoryId);
      });

      tx();

      return {
        repository_id: repositoryId,
        status: 'ok',
        files_indexed: entries.length + externalEntries.length,
        markdown_files_scanned: markdownScannedCount,
        tasks_inserted: tasksInserted,
        tasks_marked_source_removed: tasksMarkedSourceRemoved,
        tasks_marked_target_missing: tasksMarkedTargetMissing,
        skipped_markdown_count: skippedFiles.length,
        skipped_files: skippedFiles,
        duration_ms: Date.now() - startedAt,
      };
    } finally {
      this.activeLocks.delete(repositoryId);
    }
  }

  private async walkReadOnly(rootPath: string, limit = MAX_CACHED_FILES): Promise<WalkedEntry[]> {
    const results: WalkedEntry[] = [];
    const queue: Array<{ absDir: string; depth: number }> = [{ absDir: rootPath, depth: 0 }];

    while (queue.length > 0 && results.length < limit) {
      const current = queue.shift()!;
      if (current.depth >= MAX_SCAN_DEPTH) continue;

      let dirEntries;
      try {
        dirEntries = await fs.readdir(current.absDir, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const dirent of dirEntries) {
        if (results.length >= limit) break;
        if (dirent.isSymbolicLink()) continue;
        if (dirent.isDirectory() && SCAN_IGNORE_DIRS.has(dirent.name)) continue;

        const absPath = join(current.absDir, dirent.name);
        const relPath = relative(rootPath, absPath).replaceAll('\\', '/');
        const nextDepth = current.depth + 1;

        if (dirent.isDirectory()) {
          results.push({
            relativePath: relPath,
            fileName: dirent.name,
            isDirectory: true,
            sizeBytes: 0,
            depth: nextDepth,
          });
          if (nextDepth < MAX_SCAN_DEPTH) {
            queue.push({ absDir: absPath, depth: nextDepth });
          }
        } else if (dirent.isFile()) {
          let sizeBytes = 0;
          try {
            const st = await fs.stat(absPath);
            sizeBytes = st.size;
          } catch {
            sizeBytes = 0;
          }
          results.push({
            relativePath: relPath,
            fileName: dirent.name,
            isDirectory: false,
            sizeBytes,
            depth: nextDepth,
          });
        }
      }
    }

    return results;
  }
}
