// Thin fetch wrapper. Every request is sent with the custom header the server's CSRF guard requires,
// and the session cookie travels automatically (HttpOnly — the browser never exposes it to scripts).

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields || null;
  }
}

async function request(method, path, body) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: { 'x-requested-with': 'nlc-web', ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return null;
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    if (!res.ok) throw new ApiError(res.status, 'Request failed.');
    return res;
  }
  const json = await res.json();
  if (!json.ok) throw new ApiError(res.status, json.error?.message || 'Something went wrong.', json.error?.fields);
  return json.data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b = {}) => request('PUT', p, b),
  patch: (p, b = {}) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
  upload: (p, formData, method = 'POST') => request(method, p, formData),
};

/** Open an authenticated file (private uploads) in a new tab. */
export async function openProtected(path) {
  const res = await fetch(`/api${path}`, { credentials: 'include', headers: { 'x-requested-with': 'nlc-web' } });
  if (!res.ok) throw new ApiError(res.status, 'Could not open that file.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Download a CSV (or any file) from an authenticated endpoint. */
export async function downloadProtected(path, filename) {
  const res = await fetch(`/api${path}`, { credentials: 'include', headers: { 'x-requested-with': 'nlc-web' } });
  if (!res.ok) throw new ApiError(res.status, 'Download failed.');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
