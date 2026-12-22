import { contextBridge, ipcRenderer } from 'electron';
import type {
  DataChangedEvent,
  PtyDataEvent,
  PtyExitEvent,
  RtmBridgeApi,
  WorkflowCompletedEvent,
} from '@shared/contracts';

const api: RtmBridgeApi = {
  getApiBaseUrl: () => ipcRenderer.invoke('rtm:get-api-base-url'),

  dialog: {
    pickFolder: (defaultPath?: string) => ipcRenderer.invoke('rtm:dialog:pick-folder', defaultPath),
    pickPath: (mode: 'file' | 'folder', defaultPath?: string) =>
      ipcRenderer.invoke('rtm:dialog:pick-path', mode, defaultPath),
  },

  pty: {
    startWorkflowSession: (req) => ipcRenderer.invoke('rtm:pty:start', req),
    write: (sessionId, data) => ipcRenderer.send('rtm:pty:write', sessionId, data),
    resize: (sessionId, cols, rows) => ipcRenderer.send('rtm:pty:resize', sessionId, cols, rows),
    closeAndRescan: (sessionId) => ipcRenderer.invoke('rtm:pty:close-and-rescan', sessionId),
    getActiveSessions: () => ipcRenderer.invoke('rtm:pty:active-sessions'),
    onData: (cb: (event: PtyDataEvent) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, payload: PtyDataEvent) => cb(payload);
      ipcRenderer.on('rtm:pty:data', handler);
      return () => ipcRenderer.removeListener('rtm:pty:data', handler);
    },
    onExit: (cb: (event: PtyExitEvent) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, payload: PtyExitEvent) => cb(payload);
      ipcRenderer.on('rtm:pty:exit', handler);
      return () => ipcRenderer.removeListener('rtm:pty:exit', handler);
    },
  },

  events: {
    onDataChanged: (cb: (event: DataChangedEvent) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, payload: DataChangedEvent) => cb(payload);
      ipcRenderer.on('rtm:data-changed', handler);
      return () => ipcRenderer.removeListener('rtm:data-changed', handler);
    },
    onWorkflowCompleted: (cb: (event: WorkflowCompletedEvent) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, payload: WorkflowCompletedEvent) => cb(payload);
      ipcRenderer.on('rtm:workflow-completed', handler);
      return () => ipcRenderer.removeListener('rtm:workflow-completed', handler);
    },
  },
};

contextBridge.exposeInMainWorld('rtm', api);
