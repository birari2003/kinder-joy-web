import { apiRouter } from '../local-api/routes';
import type { ApiEnvelope, ApiErrorEnvelope, RoleId } from '../types/domain';

let activeActor: { name: string; role: RoleId } = {
  name: 'Gaurav Birari',
  role: 'super_admin',
};

export function setApiActor(name: string, role: RoleId): void {
  activeActor = { name, role };
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string } = {}
): Promise<ApiEnvelope<T>> {
  const { idempotencyKey, headers, ...rest } = options;
  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-actor-role': activeActor.role,
    'x-actor-name': encodeURIComponent(activeActor.name),
    ...(idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  const res = apiRouter.handle(
    rest.method ?? 'GET',
    path,
    reqHeaders,
    rest.body as string | undefined
  );

  const payload = res.payload as ApiEnvelope<T> | ApiErrorEnvelope;
  if (!payload.success) {
    const err = payload as ApiErrorEnvelope;
    throw new ApiClientError(
      res.status,
      err.error?.code || 'REQUEST_FAILED',
      err.message || 'Unable to complete operation.',
      err.error?.details
    );
  }
  return payload as ApiEnvelope<T>;
}

export function makeIdempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
