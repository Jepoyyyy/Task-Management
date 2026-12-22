export interface TabItem<T extends string = string> {
  key: T;
  label: string;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  className?: string;
}

/**
 * Segmented tab switcher styled on Warm Stone surface with Muted Teal active state.
 * @example
 * <Tabs items={[{ key: 'board', label: 'Board' }, { key: 'git', label: 'Git Review' }]} activeKey="board" onChange={setTab} />
 */
export function Tabs<T extends string = string>({
  items,
  activeKey,
  onChange,
  className = '',
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={['inline-flex items-center gap-1 rounded-card bg-sidebar p-1', className].join(' ')}
    >
      {items.map((item) => {
        const isActive = item.key === activeKey;
        return (
          <button
            key={item.key}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.key)}
            className={[
              'rounded-control px-3.5 py-1.5 text-sm transition-colors',
              isActive
                ? 'bg-card text-primary font-semibold border border-border shadow-sm'
                : 'text-muted-foreground font-medium hover:text-foreground border border-transparent',
            ].join(' ')}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
