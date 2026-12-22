import type Database from 'better-sqlite3';
import { accessSync, constants, existsSync } from 'fs';
import { DomainError, ERROR_CODES, UpdateSettingsSchema, type AppSettings } from '@shared/contracts';
import { DEFAULT_SETTINGS } from '../db/seeds';

function isExecutable(binPath: string): boolean {
  try {
    if (!existsSync(binPath)) return false;
    accessSync(binPath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export class SettingsService {
  private activeApiPort: number;
  private apiPortError: string | null = null;

  constructor(
    private readonly db: Database.Database,
    private readonly dbPath: string
  ) {
    this.activeApiPort = this.getApiPort();
  }

  setRuntimeApiStatus(activePort: number, error: string | null): void {
    this.activeApiPort = activePort;
    this.apiPortError = error;
  }

  getCliBinaryPath(): string {
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = 'cli_binary_path'")
      .get() as { value: string } | undefined;
    return row?.value ?? DEFAULT_SETTINGS.cli_binary_path;
  }

  getApiPort(): number {
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = 'api_port'")
      .get() as { value: string } | undefined;
    const parsed = Number(row?.value ?? DEFAULT_SETTINGS.api_port);
    return Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535 ? parsed : 43123;
  }

  get(): AppSettings {
    const cliBinaryPath = this.getCliBinaryPath();
    const apiPort = this.getApiPort();
    return {
      cli_binary_path: cliBinaryPath,
      cli_binary_exists: isExecutable(cliBinaryPath),
      api_port: apiPort,
      active_api_port: this.activeApiPort,
      db_path: this.dbPath,
      api_port_error: this.apiPortError,
    };
  }

  update(input: unknown): AppSettings {
    const parsed = UpdateSettingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid settings update', 400, parsed.error.flatten());
    }

    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);

    if (parsed.data.cli_binary_path !== undefined) {
      upsert.run('cli_binary_path', parsed.data.cli_binary_path, now);
    }
    if (parsed.data.api_port !== undefined) {
      upsert.run('api_port', String(parsed.data.api_port), now);
    }

    return this.get();
  }
}
