export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  REPO_PATH_INVALID: 'REPO_PATH_INVALID',
  REPO_PATH_DUPLICATE: 'REPO_PATH_DUPLICATE',
  CODING_PATH_NOT_FOUND: 'CODING_PATH_NOT_FOUND',
  REPO_PATH_MISSING: 'REPO_PATH_MISSING',
  SCAN_IN_PROGRESS: 'SCAN_IN_PROGRESS',
  PTY_SESSION_ACTIVE: 'PTY_SESSION_ACTIVE',
  CLI_BINARY_NOT_FOUND: 'CLI_BINARY_NOT_FOUND',
  NOT_A_GIT_REPO: 'NOT_A_GIT_REPO',
  GIT_COMMIT_FAILED: 'GIT_COMMIT_FAILED',
  API_PORT_IN_USE: 'API_PORT_IN_USE',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  error: ApiErrorPayload;
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorPayload };

export class DomainError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}
