import { describe, expect, it } from 'vitest';
import {
  parseMarkdownChecklists,
  resolveMilestoneFromMarkdownPath,
} from '../../electron/main/utils/markdown-checklist';

describe('markdown checklist parser', () => {
  it('parses unchecked and checked tasks, extracts T-XX task indices, and skips code fences', () => {
    const md = [
      '# Tasks',
      '- [ ] `T-01`: Setup database schema',
      '- [x] `T-02` - Build scanner service',
      '- [X] Plain completed item without index',
      '```markdown',
      '- [ ] Ignored inside code block',
      '```',
      '  - [ ] Nested unchecked item',
    ].join('\n');

    const items = parseMarkdownChecklists(md);
    expect(items).toHaveLength(4);
    expect(items[0]).toMatchObject({ checked: false, taskIndex: 'T-01', title: 'Setup database schema' });
    expect(items[1]).toMatchObject({ checked: true, taskIndex: 'T-02', title: 'Build scanner service' });
    expect(items[2]).toMatchObject({ checked: true, taskIndex: null, title: 'Plain completed item without index' });
    expect(items[3]).toMatchObject({ checked: false, taskIndex: null, title: 'Nested unchecked item' });
  });

  it('maps docs/workflows/<slug>/04-tasks.md to workflow milestone <slug>', () => {
    expect(resolveMilestoneFromMarkdownPath('docs/workflows/repo-task-manager/04-tasks.md')).toEqual({
      slug: 'repo-task-manager',
      title: 'repo-task-manager',
      isWorkflow: true,
    });

    expect(resolveMilestoneFromMarkdownPath('notes/release-todo.md')).toEqual({
      slug: 'notes',
      title: 'notes',
      isWorkflow: false,
    });
  });
});
