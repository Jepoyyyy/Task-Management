import { useState, type FormEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { FormField, FormModal } from '@/components/shared';
import { useCreateRepository } from '../hooks/useRepositories';

export interface AddRepositoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (repositoryId: string) => void;
}

/**
 * Modal for registering a new local repository using the native OS directory picker (no upfront scan).
 * @example
 * <AddRepositoryModal isOpen={open} onClose={close} onCreated={(id) => selectRepo(id)} />
 */
export function AddRepositoryModal({ isOpen, onClose, onCreated }: AddRepositoryModalProps) {
  const [rootPath, setRootPath] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createRepo = useCreateRepository();

  const handleBrowse = async () => {
    const picked = await window.rtm?.dialog.pickFolder(rootPath || undefined);
    if (picked) {
      setRootPath(picked);
      setError(null);
      if (!name.trim()) {
        const parts = picked.replace(/\/+$/, '').split('/');
        setName(parts[parts.length - 1] ?? '');
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rootPath.trim()) {
      setError('Repository folder path is required.');
      return;
    }
    try {
      const repo = await createRepo.mutateAsync({
        root_path: rootPath.trim(),
        name: name.trim() || undefined,
      });
      setRootPath('');
      setName('');
      onClose();
      onCreated?.(repo.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add repository');
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      title="Add Repository"
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={createRepo.isPending}
      submitLabel="Add Repository"
    >
      <FormField
        label="Repository Directory Path"
        required
        error={error}
        hint="Saved to SQLite immediately without scanning upfront (Lazy Auto-Scan runs when opened)."
      >
        <div className="flex gap-2">
          <Input
            value={rootPath}
            onChange={(e) => {
              setRootPath(e.target.value);
              setError(null);
            }}
            placeholder="/home/jepoy/portfolio/My-Project"
            mono
            invalid={!!error}
          />
          <Button variant="secondary" onClick={() => void handleBrowse()}>
            Browse...
          </Button>
        </div>
      </FormField>

      <FormField label="Display Name (Optional)" hint="Defaults to the folder name if left blank.">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="My-Project"
        />
      </FormField>
    </FormModal>
  );
}
