import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { FolderCategory, FolderMapping } from '@shared/contracts';
import { Button, Input, Select } from '@/components/ui';
import { FormModal } from '@/components/shared';
import { useUpdateFolderMappings } from '../hooks/useExplorer';

interface MappingDraft {
  category: FolderCategory;
  label: string;
  relative_path: string;
  is_auto_detected: boolean;
}

const CATEGORY_OPTIONS = [
  { value: 'assets', label: 'Assets' },
  { value: 'workflows', label: 'Workflows' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'code_repo', label: 'Code Repo' },
  { value: 'agents', label: '.agents' },
  { value: 'custom', label: 'Custom' },
];

export interface FolderMappingModalProps {
  repositoryId: string;
  mappings: FolderMapping[];
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

/**
 * Modal for configuring default folder categories and adding Custom per-repo folder mappings.
 * @example
 * <FolderMappingModal repositoryId={repo.id} mappings={mappings} isOpen={open} onClose={close} />
 */
export function FolderMappingModal({
  repositoryId,
  mappings,
  isOpen,
  onClose,
  onSaved,
}: FolderMappingModalProps) {
  const [rows, setRows] = useState<MappingDraft[]>([]);
  const updateMappings = useUpdateFolderMappings(repositoryId);

  useEffect(() => {
    if (isOpen) {
      setRows(
        mappings.map((m) => ({
          category: m.category,
          label: m.label,
          relative_path: m.relative_path,
          is_auto_detected: m.is_auto_detected,
        }))
      );
    }
  }, [isOpen, mappings]);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { category: 'custom', label: 'Custom Folder', relative_path: '', is_auto_detected: false },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = rows.filter((r) => r.relative_path.trim().length > 0 && r.label.trim().length > 0);
    await updateMappings.mutateAsync(cleaned);
    onSaved?.();
    onClose();
  };

  return (
    <FormModal
      isOpen={isOpen}
      title="Configure Folder Mappings"
      size="lg"
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={updateMappings.isPending}
      submitLabel="Save Mappings"
    >
      <p className="text-xs text-muted-foreground">
        Auto-detected categories (Assets, Workflows, Documentation, Code Repo, .agents) can be customized or extended with Custom mappings per repository.
      </p>

      <div className="flex flex-col gap-2.5">
        {rows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-3">
              <Select
                className="w-full"
                value={row.category}
                options={CATEGORY_OPTIONS}
                onChange={(e) => {
                  const nextCat = e.target.value as FolderCategory;
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, category: nextCat, is_auto_detected: false } : r
                    )
                  );
                }}
              />
            </div>
            <div className="col-span-3">
              <Input
                value={row.label}
                placeholder="Label"
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, label: e.target.value, is_auto_detected: false } : r
                    )
                  )
                }
              />
            </div>
            <div className="col-span-5">
              <Input
                value={row.relative_path}
                placeholder="relative/folder/path"
                mono
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, relative_path: e.target.value, is_auto_detected: false } : r
                    )
                  )
                }
              />
            </div>
            <div className="col-span-1 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove mapping"
                onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div>
        <Button variant="secondary" size="sm" onClick={addRow}>
          + Add Custom Mapping
        </Button>
      </div>
    </FormModal>
  );
}
