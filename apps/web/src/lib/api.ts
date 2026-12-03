import type { ApiErrorBody, ApiErrorCode } from '@wc/core';

export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'network' | 'unauthorized',
    message: string,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      ...(body !== undefined && {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
      }),
    });
  } catch {
    throw new RequestError(0, 'network', 'Нет связи с сервером');
  }
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) {
    throw new RequestError(401, 'unauthorized', 'Вход истёк — обновите страницу');
  }
  const { error } = (await res.json().catch(() => ({}))) as Partial<ApiErrorBody>;
  throw new RequestError(
    res.status,
    error?.code ?? 'internal',
    error?.message ?? `Сервер не ответил (${res.status})`,
  );
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Что-то пошло не так';
