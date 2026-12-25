import { createBrowserClient } from '@supabase/ssr';

export const supabase = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error('Please sign in');
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session.access_token}`,
      ...options?.headers,
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function downloadApi(path: string, filename: string) {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error('Please sign in');
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api${path}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}
