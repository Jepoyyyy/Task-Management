import { appendFileSync, mkdirSync, renameSync, statSync } from 'fs';
import { dirname } from 'path';

const MAX_LOG_BYTES = 5 * 1024 * 1024;

export class StructuredLogger {
  constructor(private readonly logFilePath: string | null) {
    if (logFilePath) {
      mkdirSync(dirname(logFilePath), { recursive: true });
    }
  }

  info(event: string, meta?: Record<string, unknown>): void {
    this.write('INFO', event, meta);
  }

  warn(event: string, meta?: Record<string, unknown>): void {
    this.write('WARN', event, meta);
  }

  error(event: string, meta?: Record<string, unknown>): void {
    this.write('ERROR', event, meta);
  }

  private write(level: string, event: string, meta?: Record<string, unknown>): void {
    if (!this.logFilePath) return;
    try {
      try {
        const st = statSync(this.logFilePath);
        if (st.size > MAX_LOG_BYTES) {
          renameSync(this.logFilePath, `${this.logFilePath}.1`);
        }
      } catch {
        // File does not exist yet
      }
      const line = JSON.stringify({
        ts: new Date().toISOString(),
        level,
        event,
        ...(meta ?? {}),
      });
      appendFileSync(this.logFilePath, `${line}\n`, 'utf-8');
    } catch {
      // Never crash app on logging errors
    }
  }
}
