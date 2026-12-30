const TOKEN_KEY = 'sv_token';
const USER_KEY = 'sv_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function savedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = getToken();
  const response = await fetch(`${import.meta.env.BASE_URL}api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      clearSession();
      window.dispatchEvent(new Event('sv-unauthorized'));
    }
    const message = data?.error || data?.title || 'تعذّر تنفيذ الطلب';
    throw new ApiError(message, response.status);
  }

  return data;
}

export const authApi = {
  login: (username, password) => api('/auth/login', { method: 'POST', body: { username, password } }),
  me: () => api('/auth/me'),
};

export const entriesApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, v);
    });
    const query = qs.toString();
    return api(`/entries${query ? `?${query}` : ''}`);
  },
  create: (payload) => api('/entries', { method: 'POST', body: payload }),
  update: (id, payload) => api(`/entries/${id}`, { method: 'PUT', body: payload }),
  remove: (id) => api(`/entries/${id}`, { method: 'DELETE' }),
};

export const lookupApi = {
  search: (kind, q = '', { offset = 0, limit = 10 } = {}) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    qs.set('offset', String(offset));
    qs.set('limit', String(limit));
    return api(`/lookup/${kind}?${qs.toString()}`);
  },
};

export const reportsApi = {
  get: (from, to) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const query = qs.toString();
    return api(`/reports${query ? `?${query}` : ''}`);
  },
};

export const usersApi = {
  reps: () => api('/users/reps'),
  list: () => api('/users'),
  create: (payload) => api('/users', { method: 'POST', body: payload }),
  update: (id, payload) => api(`/users/${id}`, { method: 'PUT', body: payload }),
  remove: (id) => api(`/users/${id}`, { method: 'DELETE' }),
};
