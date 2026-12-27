import { ApiError } from './apiError';

export { ApiError };

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
const API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
    keepalive?: boolean;
  } = {},
): Promise<T> {
  if (path.startsWith('/api/') && options.token?.startsWith('firebase-static-')) {
    const { handleStaticApiFallback } = await import('./staticApiFallback');
    return handleStaticApiFallback<T>(path, options);
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token && options.token !== 'null' && options.token !== 'undefined') {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const targetUrl = path.startsWith('http://') || path.startsWith('https://') ? path : `${API_BASE}${path}`;
  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      keepalive: options.keepalive,
    });
  } catch {
    if (path.startsWith('/api/')) {
      const { handleStaticApiFallback } = await import('./staticApiFallback');
      return handleStaticApiFallback<T>(path, options);
    }
    throw new ApiError(
      'Unable to reach the Heurama server right now. Check your internet connection or refresh the page.',
      503,
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  const lowerTrimmed = text.trimStart().toLowerCase();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    lowerTrimmed.startsWith('<!doctype') ||
    lowerTrimmed.startsWith('<html');

  if (looksLikeHtml && path.startsWith('/api/')) {
    const { handleStaticApiFallback } = await import('./staticApiFallback');
    return handleStaticApiFallback<T>(path, options);
  }

  let parsed: Record<string, unknown> = {};
  let validJson = !text;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
      validJson = true;
    } catch {
      parsed = {};
      validJson = false;
    }
  }

  if (!validJson && path.startsWith('/api/')) {
    const { handleStaticApiFallback } = await import('./staticApiFallback');
    return handleStaticApiFallback<T>(path, options);
  }

  if (!res.ok) {
    const message = typeof parsed.error === 'string' ? parsed.error : `Request failed (${res.status})`;
    throw new ApiError(message, res.status, parsed);
  }

  return parsed as T;
}
