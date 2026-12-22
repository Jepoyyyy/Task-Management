import { useState } from 'react';
import type { GitTaskDiffGroup } from '@shared/contracts';
import { Button, Card, Checkbox } from '@/components/ui';
import { UnifiedDiffViewer } from './UnifiedDiffViewer';

export interface GitDiffTaskGroupProps {
  group: GitTaskDiffGroup;
  selectedFiles: Set<string>;
  onToggleFile: (relPath: string) => void;
  onToggleGroup: (files: string[], checked: boolean) => void;
  onSelectOnlyGroup: (group: GitTaskDiffGroup) => void;
  defaultExpanded?: boolean;
}

/**
 * MR-style Git Diff card grouped by Task with crisp foreground border (--git-review-border) and plain-text metadata.
 * @example
 * <GitDiffTaskGroup group={g} selectedFiles={sel} onToggleFile={toggle} onToggleGroup={toggleAll} onSelectOnlyGroup={focus} />
 */
export function GitDiffTaskGroup({
  group,
  selectedFiles,
  onToggleFile,
  onToggleGroup,
  onSelectOnlyGroup,
  defaultExpanded = false,
}: GitDiffTaskGroupProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const allPaths = group.files.map((f) => f.relative_path);
  const allChecked = allPaths.length > 0 && allPaths.every((p) => selectedFiles.has(p));

  return (
    <Card variant="git" padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Checkbox
            checked={allChecked}
            onChange={(e) => onToggleGroup(allPaths, e.target.checked)}
            aria-label={`Select all files for ${group.task_title}`}
          />
          {group.task_index ? (
            <span className="text-xs font-bold text-primary">{group.task_index}</span>
          ) : null}
          <span className="text-sm font-bold text-foreground truncate">{group.task_title}</span>
          {!expanded && group.target_path ? (
            <span className="hidden sm:inline truncate font-mono text-xs text-subtle-foreground">
              {group.target_path}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-success">
            {group.files.length} {group.files.length === 1 ? 'file' : 'files'} · +{group.total_additions} -{group.total_deletions}
          </span>
          <Button variant="subtle" size="sm" onClick={() => onSelectOnlyGroup(group)}>
            Commit {group.task_index ?? 'Task'} Only
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Collapse' : 'Expand Diff'}
          </Button>
        </div>
      </div>

      {expanded ? (
        <div className="flex flex-col gap-3 pt-1">
          {group.files.map((file) => (
            <div key={file.relative_path} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Checkbox
                  checked={selectedFiles.has(file.relative_path)}
                  onChange={() => onToggleFile(file.relative_path)}
                  label={
                    <span className="font-mono text-xs text-foreground">
                      {file.status_code} {file.relative_path}
                      {file.change_type === 'untracked' ? ' (untracked)' : ''}
                    </span>
                  }
                />
                {file.affected_task_indices.length > 1 ? (
                  <span className="text-xs text-subtle-foreground">
                    Affected tasks: {file.affected_task_indices.join(', ')}
                  </span>
                ) : null}
              </div>
              <UnifiedDiffViewer diff={file.diff} isBinary={file.is_binary} />
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
