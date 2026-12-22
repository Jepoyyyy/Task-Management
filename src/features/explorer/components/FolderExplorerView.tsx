import { useState } from 'react';
import type { CachedFile, FolderCategory } from '@shared/contracts';
import { Button, Card } from '@/components/ui';
import { AsyncStateBoundary, SearchFilterBar } from '@/components/shared';
import { useDebounce } from '@/hooks/useDebounce';
import { useCachedFiles, useFolderMappings } from '../hooks/useExplorer';
import { FolderMappingModal } from './FolderMappingModal';

const CATEGORY_RAIL: Array<{ key: FolderCategory | 'all'; label: string }> = [
  { key: 'all', label: 'All Files' },
  { key: 'assets', label: 'Assets' },
  { key: 'workflows', label: 'Workflows' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'code_repo', label: 'Code Repo' },
  { key: 'agents', label: '.agents' },
  { key: 'custom', label: 'Custom' },
];

export interface FolderExplorerViewProps {
  repositoryId: string;
  onCreateTaskFromFile: (file: CachedFile) => void;
  onMappingsUpdated: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Read-only Folder Explorer displaying the 5 default categories + Custom rail and cached repo files.
 * @example
 * <FolderExplorerView repositoryId={repo.id} onCreateTaskFromFile={openTaskModal} onMappingsUpdated={rescan} />
 */
export function FolderExplorerView({
  repositoryId,
  onCreateTaskFromFile,
  onMappingsUpdated,
}: FolderExplorerViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [isMappingModalOpen, setMappingModalOpen] = useState(false);

  const debouncedSearch = useDebounce(search, 200);
  const { data: mappings = [] } = useFolderMappings(repositoryId);
  const { data: files = [], isLoading, error, refetch } = useCachedFiles(
    repositoryId,
    selectedCategory,
    debouncedSearch
  );

  const onlyFiles = files.filter((f) => !f.is_directory);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <SearchFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Filter indexed files by path..."
          onReset={() => setSearch('')}
          className="flex-1"
        />
        <Button variant="secondary" size="sm" onClick={() => setMappingModalOpen(true)}>
          Configure Mappings
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-2 lg:col-span-3">
          {CATEGORY_RAIL.map((cat) => {
            const isActive = selectedCategory === cat.key;
            const mappedPaths =
              cat.key === 'all'
                ? []
                : mappings.filter((m) => m.category === cat.key).map((m) => m.relative_path);

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={[
                  'flex flex-col gap-0.5 rounded-control border px-3.5 py-2.5 text-left transition-colors',
                  isActive
                    ? 'border-stageActive-border bg-primary-subtle text-primary'
                    : 'border-border bg-card text-foreground hover:bg-sidebar/60',
                ].join(' ')}
              >
                <span className="text-sm font-semibold">{cat.label}</span>
                {mappedPaths.length > 0 ? (
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {mappedPaths.join(', ')}
                  </span>
                ) : cat.key !== 'all' ? (
                  <span className="text-xs text-subtle-foreground">Not mapped</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-9">
          <AsyncStateBoundary
            isLoading={isLoading}
            error={error}
            isEmpty={onlyFiles.length === 0}
            emptyTitle="No files indexed in this category"
            emptyDescription="Run Refresh Scan or map a folder to this category using Configure Mappings."
            onRetry={() => void refetch()}
          >
            <div className="flex flex-col gap-2">
              {onlyFiles.map((file) => (
                <Card
                  key={file.id}
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="truncate font-mono text-xs font-semibold text-foreground">
                      {file.relative_path}
                    </span>
                    <span className="text-xs text-subtle-foreground">
                      {formatBytes(file.size_bytes)} · Depth {file.depth}
                    </span>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onCreateTaskFromFile(file)}>
                    Link to Task
                  </Button>
                </Card>
              ))}
            </div>
          </AsyncStateBoundary>
        </div>
      </div>

      <FolderMappingModal
        repositoryId={repositoryId}
        mappings={mappings}
        isOpen={isMappingModalOpen}
        onClose={() => setMappingModalOpen(false)}
        onSaved={onMappingsUpdated}
      />
    </div>
  );
}
