import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { WorkflowStage } from '@shared/contracts';
import { Button, Card, Checkbox, Input } from '@/components/ui';
import { AsyncStateBoundary, ConfirmDialog, FormField, FormModal, StatusBadge } from '@/components/shared';
import {
  useCreateWorkflowStage,
  useDeleteWorkflowStage,
  useMilestoneWorkflowConfig,
  useReorderWorkflowStages,
  useUpdateWorkflowStage,
  useWorkflowStages,
} from '../hooks/useSettings';

export interface WorkflowStagesEditorProps {
  milestoneId?: string;
  title?: string;
  subtitle?: string;
  headerActions?: ReactNode;
}

/**
 * Configurable Workflow Stages CRUD manager supporting both Global preset and Per-Milestone overrides.
 * @example
 * <WorkflowStagesEditor />
 * <WorkflowStagesEditor milestoneId={milestone.id} title="Milestone Workflow Stages" />
 */
export function WorkflowStagesEditor({
  milestoneId,
  title,
  subtitle,
  headerActions,
}: WorkflowStagesEditorProps = {}) {
  const globalQuery = useWorkflowStages();
  const milestoneQuery = useMilestoneWorkflowConfig(milestoneId ?? '', Boolean(milestoneId));
  const stages = milestoneId ? (milestoneQuery.data?.stages ?? []) : (globalQuery.data ?? []);
  const isLoading = milestoneId ? milestoneQuery.isLoading : globalQuery.isLoading;
  const error = milestoneId ? milestoneQuery.error : globalQuery.error;
  const refetch = milestoneId ? milestoneQuery.refetch : globalQuery.refetch;

  const createStage = useCreateWorkflowStage(milestoneId);
  const updateStage = useUpdateWorkflowStage(milestoneId);
  const reorderStages = useReorderWorkflowStages(milestoneId);
  const deleteStage = useDeleteWorkflowStage(milestoneId);

  const [editingStage, setEditingStage] = useState<WorkflowStage | null>(null);
  const [isModalOpen, setModalOpen] = useState(false);
  const [deletingStage, setDeletingStage] = useState<WorkflowStage | null>(null);

  const [stageKey, setStageKey] = useState('');
  const [name, setName] = useState('');
  const [skillCommand, setSkillCommand] = useState('');
  const [artifactFilename, setArtifactFilename] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditingStage(null);
    setStageKey('');
    setName('');
    setSkillCommand('/rtm-custom {{slug}}');
    setArtifactFilename('custom-artifact.md');
    setIsEnabled(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (stage: WorkflowStage) => {
    setEditingStage(stage);
    setStageKey(stage.stage_key);
    setName(stage.name);
    setSkillCommand(stage.skill_command);
    setArtifactFilename(stage.artifact_filename);
    setIsEnabled(stage.is_enabled);
    setFormError(null);
    setModalOpen(true);
  };

  const moveStage = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= stages.length) return;
    const ids = stages.map((s) => s.id);
    const [item] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, item);
    reorderStages.mutate(ids);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      if (editingStage) {
        await updateStage.mutateAsync({
          id: editingStage.id,
          stage_key: stageKey.trim(),
          name: name.trim(),
          skill_command: skillCommand.trim(),
          artifact_filename: artifactFilename.trim(),
          is_enabled: isEnabled,
        });
      } else {
        await createStage.mutateAsync({
          stage_key: stageKey.trim(),
          name: name.trim(),
          skill_command: skillCommand.trim(),
          artifact_filename: artifactFilename.trim(),
          is_enabled: isEnabled,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save stage');
    }
  };

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-bold text-foreground">
            {title ?? 'Configurable Workflow Stages'}
          </h2>
          <p className="text-xs text-subtle-foreground">
            {subtitle ?? 'Duplicated from wf-pipeline — reorder, edit commands, or add custom stages.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          <Button size="sm" onClick={openCreate}>
            + Add Stage
          </Button>
        </div>
      </div>

      <AsyncStateBoundary
        isLoading={isLoading}
        error={error}
        isEmpty={stages.length === 0}
        emptyTitle="No workflow stages configured"
        onRetry={() => void refetch()}
      >
        <div className="flex flex-col gap-2">
          {stages.map((stage, idx) => (
            <div
              key={stage.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-background px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0 || reorderStages.isPending}
                    onClick={() => moveStage(idx, -1)}
                    aria-label="Move stage up"
                    className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === stages.length - 1 || reorderStages.isPending}
                    onClick={() => moveStage(idx, 1)}
                    aria-label="Move stage down"
                    className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="w-5 text-xs font-semibold text-subtle-foreground">{idx + 1}</span>
                <span className="w-36 truncate text-sm font-semibold text-foreground">{stage.name}</span>
                <span className="truncate font-mono text-xs text-primary">{stage.skill_command}</span>
                <span className="truncate font-mono text-xs text-muted-foreground">{stage.artifact_filename}</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => updateStage.mutate({ id: stage.id, is_enabled: !stage.is_enabled })}
                >
                  <StatusBadge
                    tone={stage.is_enabled ? 'success' : 'neutral'}
                    label={stage.is_enabled ? 'ON' : 'OFF'}
                  />
                </button>
                <Button variant="secondary" size="sm" onClick={() => openEdit(stage)}>
                  Edit
                </Button>
                <button
                  type="button"
                  aria-label={`Delete stage ${stage.name}`}
                  onClick={() => setDeletingStage(stage)}
                  className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </AsyncStateBoundary>

      <FormModal
        isOpen={isModalOpen}
        title={editingStage ? `Edit Stage: ${editingStage.name}` : 'Add Workflow Stage'}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmit}
        isSubmitting={createStage.isPending || updateStage.isPending}
        submitLabel="Save Stage"
      >
        <FormField label="Stage Key (kebab-case)" required error={formError}>
          <Input value={stageKey} onChange={(e) => setStageKey(e.target.value)} placeholder="discover" mono />
        </FormField>
        <FormField label="Stage Name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Discover" />
        </FormField>
        <FormField label="Skill Command (supports {{slug}})" required>
          <Input
            value={skillCommand}
            onChange={(e) => setSkillCommand(e.target.value)}
            placeholder="/rtm-discover {{slug}}"
            mono
          />
        </FormField>
        <FormField label="Expected Artifact Filename (inside docs/workflows/<slug>/)" required>
          <Input
            value={artifactFilename}
            onChange={(e) => setArtifactFilename(e.target.value)}
            placeholder="01-discovery-log.md"
            mono
          />
        </FormField>
        <Checkbox
          checked={isEnabled}
          onChange={(e) => setIsEnabled(e.target.checked)}
          label="Stage enabled in Workflow Milestones"
        />
      </FormModal>

      <ConfirmDialog
        isOpen={Boolean(deletingStage)}
        title={`Delete stage "${deletingStage?.name ?? ''}"?`}
        description="This removes the stage from the configurable workflow preset in SQLite."
        confirmLabel="Delete Stage"
        variant="danger"
        isLoading={deleteStage.isPending}
        onCancel={() => setDeletingStage(null)}
        onConfirm={async () => {
          if (!deletingStage) return;
          await deleteStage.mutateAsync(deletingStage.id);
          setDeletingStage(null);
        }}
      />
    </Card>
  );
}
