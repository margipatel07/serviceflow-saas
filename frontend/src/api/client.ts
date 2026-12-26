const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export interface AuthSession {
  access_token: string;
  tenant_id: string;
  tenant_slug: string;
  role: 'admin' | 'staff' | 'customer';
  user_id: string;
  full_name: string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  session?: AuthSession | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  if (session?.tenant_id) {
    headers['X-Tenant-ID'] = session.tenant_id;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let parsedBody: unknown = null;
  if (text) {
    try {
      parsedBody = JSON.parse(text);
    } catch {
      parsedBody = text;
    }
  }

  if (!res.ok) {
    const detail =
      typeof parsedBody === 'object' &&
      parsedBody !== null &&
      'detail' in parsedBody &&
      typeof (parsedBody as { detail?: unknown }).detail === 'string'
        ? (parsedBody as { detail: string }).detail
        : `Request failed (${res.status})`;
    throw new Error(detail);
  }

  if (res.status === 204 || !text) {
    return undefined as T;
  }

  return parsedBody as T;
}