import { EventEmitter } from 'events';
import type { DataChangedEvent, WorkflowCompletedEvent } from '@shared/contracts';

export class AppEventBus {
  private readonly emitter = new EventEmitter();

  emitDataChanged(event: Omit<DataChangedEvent, 'timestamp'>): void {
    const payload: DataChangedEvent = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    this.emitter.emit('data-changed', payload);
  }

  onDataChanged(cb: (event: DataChangedEvent) => void): () => void {
    this.emitter.on('data-changed', cb);
    return () => this.emitter.off('data-changed', cb);
  }

  emitWorkflowCompleted(event: WorkflowCompletedEvent): void {
    this.emitter.emit('workflow-completed', event);
  }

  onWorkflowCompleted(cb: (event: WorkflowCompletedEvent) => void): () => void {
    this.emitter.on('workflow-completed', cb);
    return () => this.emitter.off('workflow-completed', cb);
  }
}
