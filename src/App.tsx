import { useCallback, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { WorkflowCompletedEvent, WorkflowSession } from '@shared/contracts';
import { Button, Card } from '@/components/ui';
import { AsyncStateBoundary } from '@/components/shared';
import { useIpcSync } from '@/hooks/useIpcSync';
import { queryClient } from '@/lib/query-client';
import { useMilestones } from '@/features/milestones/hooks/useMilestones';
import { AddRepositoryModal } from '@/features/repositories/components/AddRepositoryModal';
import {
  RepositorySidebar,
  type SidebarSelection,
} from '@/features/repositories/components/RepositorySidebar';
import { useRepositories } from '@/features/repositories/hooks/useRepositories';
import { useSettings } from '@/features/settings/hooks/useSettings';
import { AllRepositoriesBoardPage } from '@/pages/AllRepositoriesBoardPage';
import { RepositoryWorkspacePage } from '@/pages/RepositoryWorkspacePage';
import { SettingsPage } from '@/pages/SettingsPage';

function TaskSelfShell() {
  const [selection, setSelection] = useState<SidebarSelection>({ kind: 'all-repos' });
  const [isAddRepoOpen, setAddRepoOpen] = useState(false);
  const [activeSession, setActiveSession] = useState<WorkflowSession | null>(null);
  const [activeStageName, setActiveStageName] = useState('');

  const handleWorkflowCompleted = useCallback((ev: WorkflowCompletedEvent) => {
    setActiveSession((curr) => (curr && curr.id === ev.session_id ? null : curr));
  }, []);

  useIpcSync(handleWorkflowCompleted);

  const { data: repositories = [], isLoading, error, refetch } = useRepositories();
  const { data: allMilestones = [] } = useMilestones();
  const { data: settings } = useSettings();

  const totalTaskCount = repositories.reduce((sum, r) => sum + r.task_count, 0);
  const activeRepo =
    selection.kind === 'repo'
      ? repositories.find((r) => r.id === selection.repositoryId) ?? null
      : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <RepositorySidebar
        repositories={repositories}
        selection={selection}
        onSelect={setSelection}
        onOpenAddRepo={() => setAddRepoOpen(true)}
        totalTaskCount={totalTaskCount}
      />

      <main className="flex-1 overflow-y-auto bg-background">
        {settings?.api_port_error && selection.kind !== 'settings' ? (
          <div className="px-8 pt-6">
            <Card
              variant="outline-danger"
              padding="sm"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-xs font-semibold text-destructive">
                {settings.api_port_error}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelection({ kind: 'settings' })}
              >
                Open Settings
              </Button>
            </Card>
          </div>
        ) : null}
        {selection.kind === 'settings' ? (
          <SettingsPage />
        ) : selection.kind === 'repo' && activeRepo ? (
          <RepositoryWorkspacePage
            repository={activeRepo}
            repositories={repositories}
            allMilestones={allMilestones}
            onDeletedRepo={() => setSelection({ kind: 'all-repos' })}
            onConfigureStages={() => setSelection({ kind: 'settings' })}
            activeSession={activeSession}
            activeStageName={activeStageName}
            onSessionStarted={(session, stageName) => {
              setActiveSession(session);
              setActiveStageName(stageName);
            }}
            onSessionEnded={() => {
              setActiveSession(null);
              setActiveStageName('');
            }}
          />
        ) : (
          <AsyncStateBoundary
            isLoading={isLoading}
            error={error}
            isEmpty={repositories.length === 0}
            emptyTitle="Welcome to TaskSelf"
            emptyDescription="Add your first local repository to track milestones, tasks, folder explorer, workflow stages, and MR-style Git commits."
            emptyAction={<Button onClick={() => setAddRepoOpen(true)}>+ Add Repository</Button>}
            onRetry={() => void refetch()}
          >
            <AllRepositoriesBoardPage
              repositories={repositories}
              milestones={allMilestones}
            />
          </AsyncStateBoundary>
        )}
      </main>

      <AddRepositoryModal
        isOpen={isAddRepoOpen}
        onClose={() => setAddRepoOpen(false)}
        onCreated={(repoId) => setSelection({ kind: 'repo', repositoryId: repoId })}
      />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TaskSelfShell />
    </QueryClientProvider>
  );
}
