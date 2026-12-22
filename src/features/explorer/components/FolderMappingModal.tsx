import { useEffect, useState, type FormEvent } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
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
  { value: 'workspace', label: 'WorkSpace' },
  { value: 'docs', label: 'docs' },
  { value: 'custom', label: 'Custom' },
];

const DEFAULT_CATEGORY_LABELS: Record<FolderCategory, string> = {
  workspace: 'WorkSpace',
  docs: 'docs',
  custom: 'Custom Folder',
};

function stripTrailingSep(p: string): string {
  const cleaned = p.replace(/[\\/]+$/, '');
  return cleaned || p;
}

function toRepoMappingPath(picked: string, repoRootPath: string): string {
  const normPicked = stripTrailingSep(picked);
  const normRoot = stripTrailingSep(repoRootPath);
  if (normPicked === normRoot) return '.';
  if (normPicked.startsWith(`${normRoot}/`) || normPicked.startsWith(`${normRoot}\\`)) {
    return normPicked.slice(normRoot.length + 1).replaceAll('\\', '/');
  }
  return normPicked;
}

function resolveStartDir(repoRootPath: string, currentPath: string): string {
  const trimmed = currentPath.trim();
  if (!trimmed || trimmed === '.') return repoRootPath;
  if (trimmed.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(trimmed)) return trimmed;
  return `${stripTrailingSep(repoRootPath)}/${trimmed}`;
}

export interface FolderMappingModalProps {
  repositoryId: string;
  repoRootPath: string;
  mappings: FolderMapping[];
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

/**
 * Modal for overriding WorkSpace, docs, and Custom folder paths via native OS folder picker
 * starting directly from the active repository root_path (D-032).
 * @example
 * <FolderMappingModal repositoryId={repo.id} repoRootPath={repo.root_path} mappings={mappings} isOpen={open} onClose={close} />
 */
export function FolderMappingModal({
  repositoryId,
  repoRootPath,
  mappings,
  isOpen,
  onClose,
  onSaved,
}: FolderMappingModalProps) {
  const [rows, setRows] = useState<MappingDraft[]>([]);
  const updateMappings = useUpdateFolderMappings(repositoryId);

  useEffect(() => {
    if (!isOpen) return;
    const existing: MappingDraft[] = mappings.map((m) => ({
      category: m.category,
      label: m.label,
      relative_path: m.relative_path,
      is_auto_detected: m.is_auto_detected,
    }));
    const present = new Set(existing.map((r) => r.category));
    const seededDefaults: MappingDraft[] = [];
    for (const cat of ['workspace', 'docs'] as const) {
      if (!present.has(cat)) {
        seededDefaults.push({
          category: cat,
          label: DEFAULT_CATEGORY_LABELS[cat],
          relative_path: '',
          is_auto_detected: false,
        });
      }
    }
    setRows([...existing, ...seededDefaults]);
  }, [isOpen, mappings]);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { category: 'custom', label: 'Custom Folder', relative_path: '', is_auto_detected: false },
    ]);
  };

  const handleBrowse = async (idx: number) => {
    const row = rows[idx];
    if (!row || !window.rtm?.dialog.pickFolder) return;
    const picked = await window.rtm.dialog.pickFolder(resolveStartDir(repoRootPath, row.relative_path));
    if (!picked) return;
    const nextPath = toRepoMappingPath(picked, repoRootPath);
    setRows((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, relative_path: nextPath, is_auto_detected: false } : r
      )
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = rows.filter(
      (r) => r.relative_path.trim().length > 0 && r.label.trim().length > 0
    );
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
        Override <span className="font-semibold text-foreground">WorkSpace</span>,{' '}
        <span className="font-semibold text-foreground">docs</span>, or{' '}
        <span className="font-semibold text-foreground">Custom</span> paths directly from{' '}
        <span className="font-mono text-foreground">{repoRootPath}</span>. Manual overrides take
        precedence over auto-detection.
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
                      i === idx
                        ? {
                            ...r,
                            category: nextCat,
                            label: DEFAULT_CATEGORY_LABELS[nextCat],
                            is_auto_detected: false,
                          }
                        : r
                    )
                  );
                }}
              />
            </div>
            <div className="col-span-2">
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
                placeholder="e.g. src, ., or click Browse"
                mono
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, i) =>
                      i === idx
                        ? { ...r, relative_path: e.target.value, is_auto_detected: false }
                        : r
                    )
                  )
                }
              />
            </div>
            <div className="col-span-2 flex items-center justify-end gap-1">
              <Button
                variant="secondary"
                size="sm"
                title={`Browse from ${repoRootPath}`}
                aria-label={`Browse folder for ${row.label}`}
                onClick={() => void handleBrowse(idx)}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse
              </Button>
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
