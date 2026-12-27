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
  const signal = options?.signal ?? ((options?.method ?? 'GET').toUpperCase() === 'GET' ? AbortSignal.timeout(20_000) : undefined);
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
    if (cause instanceof DOMException && cause.name === 'TimeoutError') throw new Error('The request took too long. Please try again.');
    throw cause;
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(responseError(error, response.status));
  }
  const payload = await response.text();
  if (!payload.trim()) return null as T;
  try {
    return JSON.parse(payload) as T;
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }
}

export async function downloadApi(path: string, filename: string) {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error('Please sign in');
  const response = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
  if (!response.ok) throw new Error(responseError(await response.json().catch(() => ({})), response.status));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}
