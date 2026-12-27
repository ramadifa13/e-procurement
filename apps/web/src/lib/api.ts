import { createBrowserClient } from '@supabase/ssr';

export const supabase = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
function responseError(payload: unknown, status: number): string {
  if (!payload || typeof payload !== 'object') return `Request failed (${status})`;
  const message = (payload as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map(String).join('; ');
  if (message && typeof message === 'object') {
    const details = message as { formErrors?: unknown; fieldErrors?: Record<string, unknown> };
    const form = Array.isArray(details.formErrors) ? details.formErrors.map(String) : [];
    const fields = details.fieldErrors && typeof details.fieldErrors === 'object'
      ? Object.entries(details.fieldErrors).flatMap(([name, errors]) => Array.isArray(errors) ? errors.map(error => `${name}: ${String(error)}`) : [])
      : [];
    if (form.length || fields.length) return [...form, ...fields].join('; ');
  }
  return `Request failed (${status})`;
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error('Please sign in');
  const method = (options?.method ?? 'GET').toUpperCase();
  const timeout = AbortSignal.timeout(method === 'GET' ? 20_000 : 30_000);
  const signal = options?.signal && typeof AbortSignal.any === 'function'
    ? AbortSignal.any([options.signal, timeout])
    : options?.signal ?? timeout;
  const timeoutMessage = method === 'GET'
    ? 'The request took too long. Please try again.'
    : 'The request timed out. Its result may be unknown; refresh the page before retrying.';
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session.access_token}`,
        ...options?.headers,
      },
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'TimeoutError') throw new Error(timeoutMessage);
    throw cause;
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(responseError(error, response.status));
  }
  let payload: string;
  try {
    payload = await response.text();
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'TimeoutError') throw new Error(timeoutMessage);
    throw cause;
  }
  if (!payload.trim()) return null as T;
  try {
    return JSON.parse(payload) as T;
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }
}

export async function apiAllRecordPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const records: T[] = [];
  let page = 1;
  let total = 0;
  do {
    const separator = path.includes('?') ? '&' : '?';
    const result = await api<{ items: T[]; total: number }>(`${path}${separator}page=${page}&pageSize=100`, { signal });
    records.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
    page += 1;
  } while (records.length < total);
  return records;
}

export async function downloadApi(path: string, filename: string) {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error('Please sign in');
  const signal = AbortSignal.timeout(30_000);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { signal, headers: { Authorization: `Bearer ${data.session.access_token}` } });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'TimeoutError') throw new Error('The download request took too long. Please try again.');
    throw cause;
  }
  if (!response.ok) throw new Error(responseError(await response.json().catch(() => ({})), response.status));
  let blob: Blob;
  try {
    blob = await response.blob();
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'TimeoutError') throw new Error('The download took too long. Please try again.');
    throw cause;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
