import { basename, dirname, posix } from 'path';
import { normalizeTaskTitle, toKebabSlug } from './path-utils';

export interface ParsedChecklistItem {
  checked: boolean;
  taskIndex: string | null;
  title: string;
  normalizedTitle: string;
  lineNumber: number;
}

const CHECKLIST_RE = /^\s*-\s*\[( |x|X)\]\s*(?:`?(T-\d{1,4})`?\s*[:\-–—]?\s*)?(.+)$/;

export function parseMarkdownChecklists(content: string): ParsedChecklistItem[] {
  const results: ParsedChecklistItem[] = [];
  const lines = content.split(/\r?\n/);

  let inCodeFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = CHECKLIST_RE.exec(line);
    if (!match) continue;

    const checked = match[1].toLowerCase() === 'x';
    const taskIndex = match[2] ? match[2].trim() : null;
    const rawTitle = match[3].trim();
    if (!rawTitle) continue;

    // Strip trailing inline metadata like (`layer: be`, `refs: ...`) cleanly if needed? Keep concise up to 200 chars.
    const title = rawTitle.slice(0, 200).trim();
    if (!title) continue;

    results.push({
      checked,
      taskIndex,
      title,
      normalizedTitle: normalizeTaskTitle(title),
      lineNumber: i + 1,
    });
  }

  return results;
}

/**
 * Resolves a Milestone slug & type from a scanned Markdown relative path (D-018):
 * - docs/workflows/<slug>/04-tasks.md -> { slug: '<slug>', title: '<slug>', isWorkflow: true }
 * - other nested paths -> parent folder name (or file basename without .md)
 */
export function resolveMilestoneFromMarkdownPath(relativePath: string): {
  slug: string;
  title: string;
  isWorkflow: boolean;
} {
  const normalized = relativePath.replaceAll('\\', '/').replace(/^\/+/, '');
  const wfMatch = /(?:^|\/)(?:docs\/workflows|workflows|workflow)\/([^/]+)\//i.exec(normalized);
  if (wfMatch && wfMatch[1]) {
    const slug = toKebabSlug(wfMatch[1]);
    return { slug, title: wfMatch[1], isWorkflow: true };
  }

  const dir = dirname(normalized);
  if (dir && dir !== '.') {
    const folder = posix.basename(dir);
    return { slug: toKebabSlug(folder), title: folder, isWorkflow: false };
  }

  const base = basename(normalized, '.md');
  return { slug: toKebabSlug(base), title: base, isWorkflow: false };
}
