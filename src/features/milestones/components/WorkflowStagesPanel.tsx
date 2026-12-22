import { useState } from 'react';
import type { MilestoneStageStatus, WorkflowSession } from '@shared/contracts';
import { Button } from '@/components/ui';
import { AsyncStateBoundary, ConfirmDialog, StatusBadge } from '@/components/shared';
import { EmbeddedTerminalPanel } from '@/features/terminal/components/EmbeddedTerminalPanel';
import { useMilestoneStages } from '../hooks/useMilestones';

export interface WorkflowStagesPanelProps {
  repositoryId: string;
  repoRootPath: string;
  milestoneId: string;
  onConfigureStages: () => void;
  activeSession: WorkflowSession | null;
  activeStageName: string;
  onSessionStarted: (session: WorkflowSession, stageName: string) => void;
  onSessionEnded: () => void;
}

/**
 * Configurable Workflow Pipeline list with deeper teal active row, plain stage numbers,
 * soft-warning on skipped prior stage, and integrated light Embedded PTY Terminal.
 * @example
 * <WorkflowStagesPanel repositoryId={repo.id} repoRootPath={repo.root_path} milestoneId={ms.id} ... />
 */
export function WorkflowStagesPanel({
  repositoryId,
  repoRootPath,
  milestoneId,
  onConfigureStages,
  activeSession,
  activeStageName,
  onSessionStarted,
  onSessionEnded,
}: WorkflowStagesPanelProps) {
  const { data: stages = [], isLoading, error, refetch } = useMilestoneStages(milestoneId);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launchingStageId, setLaunchingStageId] = useState<string | null>(null);
  const [pendingSkipStage, setPendingSkipStage] = useState<MilestoneStageStatus | null>(null);

  const launchStage = async (stage: MilestoneStageStatus) => {
    setLaunchError(null);
    setLaunchingStageId(stage.id);
    try {
      const bridge = window.rtm;
      if (!bridge) {
        setLaunchError('Embedded PTY Terminal requires running inside the Electron desktop app.');
        return;
      }
      const res = await bridge.pty.startWorkflowSession({
        repositoryId,
        milestoneId,
        stageId: stage.id,
      });
      if (!res.ok) {
        setLaunchError(res.error.message);
        return;
      }
      onSessionStarted(res.data, stage.name);
    } finally {
      setLaunchingStageId(null);
    }
  };

  const handleStageClick = (stage: MilestoneStageStatus, idx: number) => {
    const hasUnfinishedPrior = stages.slice(0, idx).some((prev) => !prev.artifact_exists);
    if (hasUnfinishedPrior && !stage.artifact_exists) {
      setPendingSkipStage(stage);
      return;
    }
    void launchStage(stage);
  };

  if (activeSession) {
    return (
      <EmbeddedTerminalPanel
        key={activeSession.id}
        session={activeSession}
        stageName={activeStageName}
        repoRootPath={repoRootPath}
        onRetry={() => {
          const st = stages.find((s) => s.id === activeSession.stage_id);
          const sessionId = activeSession.id;
          onSessionEnded();
          if (!st) return;
          void window.rtm?.pty
            .closeAndRescan(sessionId)
            .then(() => launchStage(st))
            .catch((err) => {
              setLaunchError(
                err instanceof Error ? err.message : 'Failed to restart workflow stage'
              );
            });
        }}
        onClosed={() => {
          onSessionEnded();
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Run or re-run any workflow stage inside the integrated terminal.
        </p>
        <Button variant="secondary" size="sm" onClick={onConfigureStages}>
          Configure Stages
        </Button>
      </div>

      {launchError ? (
        <div
          role="alert"
          className="rounded-card border border-destructive px-4 py-3 text-sm text-destructive"
        >
          {launchError}
        </div>
      ) : null}

      <AsyncStateBoundary
        isLoading={isLoading}
        error={error}
        isEmpty={stages.length === 0}
        emptyTitle="No enabled workflow stages"
        emptyDescription="Add or enable stages in Settings to run workflow commands."
        onRetry={() => void refetch()}
      >
        <div className="flex flex-col gap-2">
          {stages.map((stage, idx) => {
            const num = String(idx + 1).padStart(2, '0');
            const isReady = stage.status === 'ready';
            const isFound = stage.status === 'artifact_found';

            return (
              <div
                key={stage.id}
                className={[
                  'flex flex-wrap items-center justify-between gap-4 rounded-card border px-4 py-3 transition-colors',
                  isReady
                    ? 'border-stageActive-border bg-stageActive-bg'
                    : 'border-border bg-card',
                ].join(' ')}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {isReady ? (
                    <StatusBadge tone="primary" surface="pill" label={num} />
                  ) : (
                    <span className="w-7 text-center text-xs font-semibold text-muted-foreground">
                      {num}
                    </span>
                  )}

                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-sm font-bold text-foreground">{stage.name}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {stage.resolved_command} · Artifact: {stage.artifact_filename}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge
                    tone={isFound ? 'success' : isReady ? 'primary' : 'neutral'}
                    label={isFound ? 'Artifact Found' : isReady ? 'Ready' : 'Not Started'}
                  />
                  <Button
                    size="sm"
                    variant={isFound ? 'secondary' : isReady ? 'primary' : 'subtle'}
                    isLoading={launchingStageId === stage.id}
                    disabled={launchingStageId !== null}
                    onClick={() => handleStageClick(stage, idx)}
                  >
                    {isFound ? 'Re-run' : `Run ${stage.name}`}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </AsyncStateBoundary>

      <ConfirmDialog
        isOpen={Boolean(pendingSkipStage)}
        title="Run stage out of order?"
        description={`An earlier workflow stage has not produced its artifact yet. Continue running "${pendingSkipStage?.name ?? ''}" anyway?`}
        confirmLabel="Continue & Run"
        onCancel={() => setPendingSkipStage(null)}
        onConfirm={() => {
          const target = pendingSkipStage;
          setPendingSkipStage(null);
          if (target) void launchStage(target);
        }}
      />
    </div>
  );
}
