import type { ScanResult } from './repository';
import type { WorkflowSession } from './workflow';

export type DataChangedEntity =
  | 'repository'
  | 'milestone'
  | 'task'
  | 'folder_mapping'
  | 'workflow_stage'
  | 'settings'
  | 'scan';

export interface DataChangedEvent {
  entity: DataChangedEntity;
  action: 'created' | 'updated' | 'deleted' | 'scanned' | 'reordered';
  repository_id?: string;
  milestone_id?: string;
  task_id?: string;
  timestamp: string;
}

export interface WorkflowCompletedEvent {
  session_id: string;
  repository_id: string;
  milestone_id: string;
  stage_id: string;
  scan_result: ScanResult | null;
}

export interface PtyDataEvent {
  session_id: string;
  data: string;
}

export interface PtyExitEvent {
  session_id: string;
  repository_id: string;
  milestone_id: string;
  exit_code: number;
  signal?: number;
  closed_by_callback: boolean;
}

export interface RtmBridgeApi {
  getApiBaseUrl: () => Promise<string>;
  dialog: {
    pickFolder: (defaultPath?: string) => Promise<string | null>;
    pickPath: (mode: 'file' | 'folder', defaultPath?: string) => Promise<string | null>;
  };
  pty: {
    startWorkflowSession: (req: {
      repositoryId: string;
      milestoneId: string;
      stageId: string;
    }) => Promise<{ ok: true; data: WorkflowSession } | { ok: false; error: { code: string; message: string } }>;
    write: (sessionId: string, data: string) => void;
    resize: (sessionId: string, cols: number, rows: number) => void;
    closeAndRescan: (sessionId: string) => Promise<{ ok: true; data: ScanResult | null } | { ok: false; error: { code: string; message: string } }>;
    getActiveSessions: () => Promise<WorkflowSession[]>;
    onData: (cb: (event: PtyDataEvent) => void) => () => void;
    onExit: (cb: (event: PtyExitEvent) => void) => () => void;
  };
  events: {
    onDataChanged: (cb: (event: DataChangedEvent) => void) => () => void;
    onWorkflowCompleted: (cb: (event: WorkflowCompletedEvent) => void) => () => void;
  };
}
