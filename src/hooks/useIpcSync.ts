import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WorkflowCompletedEvent } from '@shared/contracts';

export function useIpcSync(onWorkflowCompleted?: (ev: WorkflowCompletedEvent) => void): void {
  const qc = useQueryClient();

  useEffect(() => {
    const bridge = window.rtm;
    if (!bridge) return;

    const unsubData = bridge.events.onDataChanged((ev) => {
      void qc.invalidateQueries({ queryKey: ['repositories'] });
      if (ev.entity === 'milestone' || ev.entity === 'task' || ev.entity === 'scan') {
        void qc.invalidateQueries({ queryKey: ['milestones'] });
        void qc.invalidateQueries({ queryKey: ['tasks'] });
        void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
        void qc.invalidateQueries({ queryKey: ['git-review'] });
      }
      if (ev.entity === 'folder_mapping' || ev.entity === 'scan') {
        void qc.invalidateQueries({ queryKey: ['repo-mappings'] });
        void qc.invalidateQueries({ queryKey: ['repo-files'] });
      }
      if (ev.entity === 'workflow_stage') {
        void qc.invalidateQueries({ queryKey: ['workflow-stages'] });
        void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
        void qc.invalidateQueries({ queryKey: ['milestone-workflow-config'] });
      }
      if (ev.entity === 'settings') {
        void qc.invalidateQueries({ queryKey: ['settings'] });
      }
    });

    const unsubWf = bridge.events.onWorkflowCompleted((ev) => {
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
      onWorkflowCompleted?.(ev);
    });

    return () => {
      unsubData();
      unsubWf();
    };
  }, [qc, onWorkflowCompleted]);
}
