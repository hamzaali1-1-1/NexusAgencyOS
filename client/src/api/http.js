const API_BASE = '/api';

async function request(path, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null
        ? data.message || data.error || `Request failed (${res.status})`
        : `Request failed (${res.status})`;
    const error = new Error(message);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const http = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
  downloadBlob: async (path) => {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      let message = `Download failed (${res.status})`;
      try {
        const err = await res.json();
        if (err.message) message = err.message;
      } catch {
        // ignore non-json error body
      }
      throw new Error(message);
    }
    return res.blob();
  },
};
