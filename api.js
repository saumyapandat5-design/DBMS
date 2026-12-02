const TOKEN_KEY = 'placesmart_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function uploadFile(file, category, extra = {}) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);
  for (const [k, v] of Object.entries(extra)) {
    formData.append(k, String(v));
  }
  return apiFetch('/api/files/upload', {
    method: 'POST',
    body: formData,
  });
}

export function getFileAccessUrl(fileId, mode = 'view') {
  const token = getToken();
  return `/api/files/${fileId}/${mode}?token=${encodeURIComponent(token || '')}`;
}
