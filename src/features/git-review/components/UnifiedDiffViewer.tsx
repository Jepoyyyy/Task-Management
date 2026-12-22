export interface UnifiedDiffViewerProps {
  diff: string;
  isBinary?: boolean;
}

/**
 * Renders unified Git diff lines in IBM Plex Mono with subtle Sage additions and Crimson deletions.
 * @example
 * <UnifiedDiffViewer diff={file.diff} isBinary={file.is_binary} />
 */
export function UnifiedDiffViewer({ diff, isBinary = false }: UnifiedDiffViewerProps) {
  if (isBinary) {
    return (
      <div className="rounded-control border border-border bg-background px-3 py-2 font-mono text-xs text-muted-foreground">
        {diff || 'Binary file changed'}
      </div>
    );
  }

  const lines = diff.split('\n');

  return (
    <div className="overflow-x-auto rounded-control border border-border bg-card font-mono text-xs leading-relaxed">
      {lines.map((line, idx) => {
        let toneClass = 'bg-card text-muted-foreground';
        if (line.startsWith('@@')) {
          toneClass = 'bg-info-subtle text-info';
        } else if (line.startsWith('+') && !line.startsWith('+++')) {
          toneClass = 'bg-diff-addBg text-diff-addFg';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          toneClass = 'bg-diff-delBg text-diff-delFg';
        }
        return (
          <div key={idx} className={['whitespace-pre px-3 py-0.5', toneClass].join(' ')}>
            {line || ' '}
          </div>
        );
      })}
    </div>
  );
}
