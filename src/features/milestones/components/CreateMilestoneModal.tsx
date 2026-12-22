import { useState, type FormEvent } from 'react';
import type { MilestoneType } from '@shared/contracts';
import { Input, Tabs, Textarea } from '@/components/ui';
import { FormField, FormModal } from '@/components/shared';
import { useCreateMilestone } from '../hooks/useMilestones';

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface CreateMilestoneModalProps {
  repositoryId: string;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modal for creating either a Workflow Milestone (with editable kebab-case slug) or a Quick/Fix Milestone.
 * @example
 * <CreateMilestoneModal repositoryId={repo.id} isOpen={open} onClose={close} />
 */
export function CreateMilestoneModal({ repositoryId, isOpen, onClose }: CreateMilestoneModalProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [milestoneType, setMilestoneType] = useState<MilestoneType>('workflow');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createMilestone = useCreateMilestone();

  const handleTitleChange = (next: string) => {
    setTitle(next);
    if (!slugTouched) {
      setSlug(slugify(next));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Milestone title is required.');
      return;
    }
    try {
      await createMilestone.mutateAsync({
        repository_id: repositoryId,
        title: title.trim(),
        slug: slug.trim() || undefined,
        milestone_type: milestoneType,
        description: description.trim(),
      });
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setDescription('');
      setMilestoneType('workflow');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create milestone');
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      title="New Milestone"
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={createMilestone.isPending}
      submitLabel="Create Milestone"
    >
      <FormField label="Milestone Type" required>
        <Tabs
          items={[
            { key: 'workflow', label: 'Workflow Milestone' },
            { key: 'quick', label: 'Quick / Fix Milestone' },
          ]}
          activeKey={milestoneType}
          onChange={setMilestoneType}
        />
      </FormField>

      <FormField label="Title" required error={error}>
        <Input
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="e.g., Auth Flow or Hotfix PTY Resize"
          invalid={!!error}
        />
      </FormField>

      <FormField
        label="Slug (kebab-case)"
        hint="Matches docs/workflows/<slug>/ for Workflow stages."
      >
        <Input
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugTouched(true);
          }}
          placeholder="auth-flow"
          mono
        />
      </FormField>

      <FormField label="Description (Optional)">
        <Textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief scope or goal for this feature..."
        />
      </FormField>
    </FormModal>
  );
}
