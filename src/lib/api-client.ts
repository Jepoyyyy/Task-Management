import type { ApiErrorPayload, ApiErrorResponse, ApiSuccessResponse } from '@shared/contracts';

let cachedBaseUrl: string | null = null;

async function resolveBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  if (typeof window !== 'undefined' && window.rtm?.getApiBaseUrl) {
    cachedBaseUrl = await window.rtm.getApiBaseUrl();
    return cachedBaseUrl;
  }
  return 'http://127.0.0.1:43123';
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(payload: ApiErrorPayload, status: number) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.code = payload.code;
    this.status = status;
    this.details = payload.details;
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = await resolveBaseUrl();
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const json = (await res.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  if (!res.ok || 'error' in json) {
    const errPayload: ApiErrorPayload =
      'error' in json
        ? json.error
        : { code: 'INTERNAL_ERROR', message: `HTTP ${res.status}` };
    throw new ApiClientError(errPayload, res.status);
  }
  return json.data;
}
