// HTTP client for the real member server (PostgreSQL behind a REST API).
// Active when EXPO_PUBLIC_API_URL is set. The endpoints are specified in docs/member-api.md.

import type { Backend, CloudData, CollectionChange, Session, User } from './types';

/** An error the server answered with (as opposed to no connection at all). */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Where one change goes: PUT/DELETE /inventory/<key>, DELETE /inventory to clear, same for wishlist. */
export function changeRequest(change: CollectionChange): { method: string; path: string; body?: unknown } {
  if (change.op === 'clear') return { method: 'DELETE', path: `/${change.list}` };
  const key = change.op === 'put' ? change.item.key : change.key;
  const path = `/${change.list}/${encodeURIComponent(key)}`;
  return change.op === 'put' ? { method: 'PUT', path, body: change.item } : { method: 'DELETE', path };
}

export function createApiBackend(baseUrl: string): Backend {
  const base = baseUrl.replace(/\/+$/, '');

  async function call<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Error('無法連線到伺服器，請確認網路');
    }
    if (res.status === 204) return undefined as T;
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401) throw new ApiError(401, '登入已失效，請重新登入');
      throw new ApiError(res.status, (json && typeof json.error === 'string' && json.error) || `伺服器錯誤（${res.status}）`);
    }
    return json as T;
  }

  return {
    kind: 'api',
    requestCode: (email) => call<void>('POST', '/auth/code', { email }),
    verifyCode: (email, code) => call<Session>('POST', '/auth/verify', { email, code }),
    updateProfile: (token, patch) => call<User>('PATCH', '/me', patch, token),
    sync: (token, mode, data) => call<CloudData>('POST', '/sync', { mode, ...data }, token),
    getCollection: (token) => call<Omit<CloudData, 'syncedAt'>>('GET', '/collection', undefined, token),
    async applyChange(token, change) {
      const { method, path, body } = changeRequest(change);
      await call<unknown>(method, path, body, token);
    },
    deleteAccount: (token) => call<void>('DELETE', '/me', undefined, token),
    emailExport: (token, data) => call<{ email: string }>('POST', '/export/email', data, token),
  };
}
