import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Button, Input } from '@/components/ui';

export interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  onReset?: () => void;
  showReset?: boolean;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Search and filter toolbar supporting custom filter controls and reset action.
 * @example
 * <SearchFilterBar searchValue={q} onSearchChange={setQ} onReset={reset}>
 *   <Select value={type} onChange={...} options={...} />
 * </SearchFilterBar>
 */
export function SearchFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  onReset,
  showReset = false,
  children,
  actions,
  className = '',
}: SearchFilterBarProps) {
  return (
    <div className={['flex flex-wrap items-center justify-between gap-3', className].join(' ')}>
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle-foreground" />
          <Input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9"
          />
        </div>
        {children}
        {onReset && (showReset || searchValue.trim().length > 0) ? (
          <Button variant="ghost" size="sm" onClick={onReset}>
            Reset
          </Button>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}
