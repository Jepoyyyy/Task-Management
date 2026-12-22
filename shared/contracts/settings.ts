import { z } from 'zod';

export const UpdateSettingsSchema = z.object({
  cli_binary_path: z.string().trim().min(1, 'CLI binary path is required').optional(),
  api_port: z.number().int().min(1024, 'Port must be between 1024 and 65535').max(65535).optional(),
});

export interface AppSettings {
  cli_binary_path: string;
  cli_binary_exists: boolean;
  api_port: number;
  active_api_port: number;
  db_path: string;
  api_port_error: string | null;
}
