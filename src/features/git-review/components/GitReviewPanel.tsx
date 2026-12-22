import { useEffect, useState } from 'react';
import type { GitRootReview, GitTaskDiffGroup } from '@shared/contracts';
import { Button, Card, Checkbox, Select } from '@/components/ui';
import { AsyncStateBoundary, StatusBadge } from '@/components/shared';
import { useGitCommit, useGitReview } from '../hooks/useGitReview';
import { GitCommitBar } from './GitCommitBar';
import { GitDiffTaskGroup } from './GitDiffTaskGroup';
import { UnifiedDiffViewer } from './UnifiedDiffViewer';

export interface GitReviewPanelProps {
  milestoneId: string;
}

/**
 * MR-Style Git Diff Review & Isolated Selective Commit screen scoped to a Milestone.
 * @example
 * <GitReviewPanel milestoneId={milestone.id} />
 */
export function GitReviewPanel({ milestoneId }: GitReviewPanelProps) {
  const { data, isLoading, error, refetch, isFetching } = useGitReview(milestoneId);
  const gitCommit = useGitCommit(milestoneId);

  const [selectedRootPath, setSelectedRootPath] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [expandUnassigned, setExpandUnassigned] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [lastCommitHash, setLastCommitHash] = useState<string | null>(null);

  const roots = data?.roots ?? [];
  const activeRoot: GitRootReview | undefined =
    roots.find((r) => r.git_root === selectedRootPath) ?? roots[0];

  useEffect(() => {
    if (activeRoot && activeRoot.git_root !== selectedRootPath) {
      setSelectedRootPath(activeRoot.git_root);
    }
  }, [activeRoot, selectedRootPath]);

  useEffect(() => {
    if (!activeRoot) return;
    // Pre-select matched task files by default for quick milestone review; leave unassigned unchecked
    const initial = new Set<string>();
    for (const g of activeRoot.task_groups) {
      for (const f of g.files) initial.add(f.relative_path);
    }
    setSelectedFiles(initial);
  }, [activeRoot?.git_root, activeRoot?.total_changed_files]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFile = (relPath: string) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(relPath)) next.delete(relPath);
      else next.add(relPath);
      return next;
    });
  };

  const toggleGroup = (files: string[], checked: boolean) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      for (const f of files) {
        if (checked) next.add(f);
        else next.delete(f);
      }
      return next;
    });
  };

  const selectOnlyGroup = (group: GitTaskDiffGroup) => {
    setSelectedFiles(new Set(group.files.map((f) => f.relative_path)));
  };

  const selectedTaskGroups = (activeRoot?.task_groups ?? []).filter((g) =>
    g.files.some((f) => selectedFiles.has(f.relative_path))
  );

  const handleCommit = async (message: string, markDone: boolean): Promise<boolean> => {
    if (!activeRoot) return false;
    setCommitError(null);
    setLastCommitHash(null);
    try {
      const res = await gitCommit.mutateAsync({
        git_root: activeRoot.git_root,
        files: Array.from(selectedFiles),
        message,
        mark_task_ids_done: markDone ? selectedTaskGroups.map((g) => g.task_id) : [],
      });
      setLastCommitHash(res.commit_hash);
      setSelectedFiles(new Set());
      return true;
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : 'Git commit failed');
      return false;
    }
  };

  return (
    <AsyncStateBoundary
      isLoading={isLoading}
      error={error}
      isEmpty={!activeRoot}
      emptyTitle="No Git root detected"
      onRetry={() => void refetch()}
    >
      {activeRoot ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {roots.length > 1 ? (
                <Select
                  value={activeRoot.git_root}
                  onChange={(e) => setSelectedRootPath(e.target.value)}
                  options={roots.map((r) => ({
                    value: r.git_root,
                    label: `${r.label}${r.branch ? ` (${r.branch})` : ''}`,
                  }))}
                />
              ) : (
                <span className="font-mono text-xs text-muted-foreground">
                  Git Root: {activeRoot.label}
                  {activeRoot.branch ? ` (${activeRoot.branch})` : ''}
                </span>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              isLoading={isFetching}
              onClick={() => void refetch()}
            >
              Refresh Diff
            </Button>
          </div>

          {!activeRoot.is_git_repo ? (
            <Card padding="lg" className="flex flex-col items-center gap-2 py-12 text-center">
              <p className="text-base font-bold text-foreground">
                Bukan Git repository — fitur Git Review tidak aktif
              </p>
              <p className="max-w-lg text-xs text-muted-foreground">
                Folder ini belum diinisialisasi dengan Git (.git tidak ditemukan). Board, Folder Explorer, dan Workflow tetap berfungsi normal.
              </p>
            </Card>
          ) : activeRoot.total_changed_files === 0 ? (
            <Card padding="lg" className="flex flex-col items-center gap-2 py-12 text-center">
              <p className="text-base font-bold text-foreground">Working tree clean</p>
              <p className="text-xs text-muted-foreground">
                No modified, deleted, or untracked files detected in this Git repository.
              </p>
            </Card>
          ) : (
            <>
              {activeRoot.task_groups.map((group, idx) => (
                <GitDiffTaskGroup
                  key={group.task_id}
                  group={group}
                  selectedFiles={selectedFiles}
                  onToggleFile={toggleFile}
                  onToggleGroup={toggleGroup}
                  onSelectOnlyGroup={selectOnlyGroup}
                  defaultExpanded={idx === 0}
                />
              ))}

              {activeRoot.unassigned_files.length > 0 ? (
                <Card variant="git" padding="md" className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={activeRoot.unassigned_files.every((f) =>
                          selectedFiles.has(f.relative_path)
                        )}
                        onChange={(e) =>
                          toggleGroup(
                            activeRoot.unassigned_files.map((f) => f.relative_path),
                            e.target.checked
                          )
                        }
                        aria-label="Select all unassigned files"
                      />
                      <StatusBadge tone="warning" label="Unassigned Changes" />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-subtle-foreground">
                        {activeRoot.unassigned_files.length} files · Not matched to any target_path
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setExpandUnassigned((v) => !v)}
                      >
                        {expandUnassigned ? 'Collapse' : 'Inspect'}
                      </Button>
                    </div>
                  </div>

                  {expandUnassigned ? (
                    <div className="flex flex-col gap-3 pt-1">
                      {activeRoot.unassigned_files.map((file) => (
                        <div key={file.relative_path} className="flex flex-col gap-2">
                          <Checkbox
                            checked={selectedFiles.has(file.relative_path)}
                            onChange={() => toggleFile(file.relative_path)}
                            label={
                              <span className="font-mono text-xs text-foreground">
                                {file.status_code} {file.relative_path}
                              </span>
                            }
                          />
                          <UnifiedDiffViewer diff={file.diff} isBinary={file.is_binary} />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </Card>
              ) : null}

              <GitCommitBar
                selectedFileCount={selectedFiles.size}
                selectedTaskLabels={selectedTaskGroups.map(
                  (g) => g.task_index ?? g.task_title
                )}
                isSubmitting={gitCommit.isPending}
                error={commitError}
                lastCommitHash={lastCommitHash}
                onCommit={handleCommit}
              />
            </>
          )}
        </div>
      ) : null}
    </AsyncStateBoundary>
  );
}
