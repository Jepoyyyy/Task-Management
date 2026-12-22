import type { ReactNode } from 'react';
import { AsyncStateBoundary } from './AsyncStateBoundary';

export interface ColumnDef<T> {
  key: string;
  header: ReactNode;
  align?: 'left' | 'center' | 'right';
  render?: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  rowKey: keyof T | ((row: T) => string | number);
  isLoading?: boolean;
  error?: Error | string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
}

/**
 * Reusable token-styled data table with built-in Loading, Error, and Empty state coverage.
 * @example
 * <DataTable columns={[{ key: 'name', header: 'File' }]} data={files} rowKey={(r) => r.id} />
 */
export function DataTable<T extends object>({
  columns,
  data,
  rowKey,
  isLoading = false,
  error = null,
  onRetry,
  emptyTitle = 'No rows found',
  emptyDescription,
  onRowClick,
}: DataTableProps<T>) {
  const resolveKey = (row: T): string | number => {
    if (typeof rowKey === 'function') return rowKey(row);
    return String((row as Record<string, unknown>)[String(rowKey)]);
  };

  return (
    <AsyncStateBoundary
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      onRetry={onRetry}
    >
      <div className="overflow-x-auto rounded-card border border-border bg-card">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-sidebar/60 text-xs font-semibold text-muted-foreground">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={[
                    'px-4 py-3',
                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                  ].join(' ')}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((row, idx) => (
              <tr
                key={resolveKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={[
                  'bg-card transition-colors',
                  onRowClick ? 'cursor-pointer hover:bg-background' : '',
                ].join(' ')}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={[
                      'px-4 py-3 text-foreground',
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                    ].join(' ')}
                  >
                    {col.render
                      ? col.render(row, idx)
                      : String((row as Record<string, unknown>)[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AsyncStateBoundary>
  );
}
