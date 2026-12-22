import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AsyncStateBoundary, PageHeader, StatusBadge } from '@/components/shared';

describe('Tier 2 Shared Composites (T-12)', () => {
  it('renders PageHeader with > breadcrumbs and actions', () => {
    const onBack = vi.fn();
    render(
      <PageHeader
        breadcrumbs={[{ label: 'Task-Management', onClick: onBack }, { label: 'repo-task-manager' }]}
        title="repo-task-manager"
      />
    );
    expect(screen.getByText('>')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Task-Management'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('covers loading, error (+ Retry), empty, and ready states in AsyncStateBoundary', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <AsyncStateBoundary isLoading>
        <div>Loaded</div>
      </AsyncStateBoundary>
    );
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    rerender(
      <AsyncStateBoundary error="Disk failed" onRetry={onRetry}>
        <div>Loaded</div>
      </AsyncStateBoundary>
    );
    expect(screen.getByText('Disk failed')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <AsyncStateBoundary isEmpty emptyTitle="No tasks yet">
        <div>Loaded</div>
      </AsyncStateBoundary>
    );
    expect(screen.getByText('No tasks yet')).toBeInTheDocument();

    rerender(
      <AsyncStateBoundary>
        <div>Loaded</div>
      </AsyncStateBoundary>
    );
    expect(screen.getByText('Loaded')).toBeInTheDocument();
  });

  it('renders StatusBadge in plain-text minimalist mode by default', () => {
    render(<StatusBadge tone="success" label="Completed" />);
    const el = screen.getByText('Completed').parentElement!;
    expect(el.className).toContain('text-success');
    expect(el.className).not.toContain('rounded-pill');
  });
});
