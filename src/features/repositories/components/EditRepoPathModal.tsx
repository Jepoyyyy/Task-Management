import { useEffect, useState, type FormEvent } from 'react';
import type { Repository } from '@shared/contracts';
import { Button, Input } from '@/components/ui';
import { FormField, FormModal } from '@/components/shared';
import { useScanRepository, useUpdateRepository } from '../hooks/useRepositories';

export interface EditRepoPathModalProps {
  repository: Repository | null;
  onClose: () => void;
}

/**
 * Non-destructive recovery modal for updating a repository's moved or missing root_path.
 * @example
 * <EditRepoPathModal repository={editingRepo} onClose={() => setEditingRepo(null)} />
 */
export function EditRepoPathModal({ repository, onClose }: EditRepoPathModalProps) {
  const [rootPath, setRootPath] = useState(repository?.root_path ?? '');
  const [name, setName] = useState(repository?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const updateRepo = useUpdateRepository();
  const scanRepo = useScanRepository();

  useEffect(() => {
    if (repository) {
      setRootPath(repository.root_path);
      setName(repository.name);
      setError(null);
    }
  }, [repository]);

  const handleBrowse = async () => {
    const picked = await window.rtm?.dialog.pickFolder(rootPath || undefined);
    if (picked) {
      setRootPath(picked);
      setError(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!repository) return;
    setError(null);
    try {
      await updateRepo.mutateAsync({
        id: repository.id,
        root_path: rootPath.trim(),
        name: name.trim() || repository.name,
      });
      await scanRepo.mutateAsync(repository.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update repository path');
    }
  };

  return (
    <FormModal
      isOpen={Boolean(repository)}
      title="Edit Repository Path"
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={updateRepo.isPending || scanRepo.isPending}
      submitLabel="Save & Rescan"
    >
      <FormField label="Repository Name" required>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField
        label="New Directory Path"
        required
        error={error}
        hint="Existing milestones and tasks in SQLite stay preserved."
      >
        <div className="flex gap-2">
          <Input
            value={rootPath}
            onChange={(e) => {
              setRootPath(e.target.value);
              setError(null);
            }}
            mono
            invalid={!!error}
          />
          <Button variant="secondary" onClick={() => void handleBrowse()}>
            Browse...
          </Button>
        </div>
      </FormField>
    </FormModal>
  );
}
