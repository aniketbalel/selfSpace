const TOKEN_KEY = 'taskchat_jwt';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

export function withAuthUrl(url) {
  if (!url) return '';
  const token = getStoredToken();
  if (!token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}token=${encodeURIComponent(token)}`;
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  getSystemInfo: () => request('/api/system/info'),
  connectCloud: (payload) =>
    request('/api/system/cloud/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNetworkInfo: () => request('/api/system/network'),

  register: async (payload) => {
    const res = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res?.token) setStoredToken(res.token);
    return res;
  },
  login: async (payload) => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res?.token) setStoredToken(res.token);
    return res;
  },
  logout: async () => {
    setStoredToken('');
    return request('/api/auth/logout', { method: 'POST' }).catch(() => ({ ok: true }));
  },
  getMe: () => request('/api/auth/me'),

  getCategories: () => request('/api/categories'),
  createCategory: (payload) =>
    request('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id, payload) =>
    request(`/api/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCategory: (id) => request(`/api/categories/${id}`, { method: 'DELETE' }),

  getProjects: (includeArchived = false) =>
    request(`/api/projects${includeArchived ? '?includeArchived=1' : ''}`),
  createProject: (payload) =>
    request('/api/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProject: (id, payload) =>
    request(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteProject: (id) => request(`/api/projects/${id}`, { method: 'DELETE' }),

  getProjectMembers: (projectId) => request(`/api/projects/${projectId}/members`),
  addProjectMember: (projectId, identifier) =>
    request(`/api/projects/${projectId}/members`, {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),
  removeProjectMember: (projectId, userId) =>
    request(`/api/projects/${projectId}/members/${userId}`, { method: 'DELETE' }),

  getProjectMessages: (projectId, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/projects/${projectId}/messages${suffix}`);
  },
  getSmartMessages: (view, q = '') => {
    const qs = new URLSearchParams({ view });
    if (q) qs.set('q', q);
    return request(`/api/messages/smart?${qs.toString()}`);
  },
  createMessage: (projectId, payloadOrFormData) => {
    const isForm = payloadOrFormData instanceof FormData;
    return request(`/api/projects/${projectId}/messages`, {
      method: 'POST',
      body: isForm ? payloadOrFormData : JSON.stringify(payloadOrFormData),
    });
  },
  updateMessage: (id, payload) =>
    request(`/api/messages/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  toggleReaction: (id, stickerId) =>
    request(`/api/messages/${id}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ sticker_id: stickerId }),
    }),
  moveMessage: (id, targetProjectId) =>
    request(`/api/messages/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ target_project_id: targetProjectId }),
    }),
  deleteMessage: (id) => request(`/api/messages/${id}`, { method: 'DELETE' }),

  getStickers: () => request('/api/stickers'),
  createSticker: (payload) =>
    request('/api/stickers', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSticker: (id) => request(`/api/stickers/${id}`, { method: 'DELETE' }),
};
