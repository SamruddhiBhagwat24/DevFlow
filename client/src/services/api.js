import axios from 'axios';

const TOKEN_STORAGE_KEY = 'devflow_auth_token';

/**
 * Centralized JWT storage helpers.
 * Note on security trade-offs: Storing JWTs in localStorage is simple for a
 * decoupled SPA assessment, but leaves the token accessible to JavaScript if
 * an XSS vulnerability occurs. In production, prefer HttpOnly, Secure,
 * SameSite cookies set by the backend.
 */
export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthAttempt) {
      clearStoredToken();
      if (typeof onUnauthorizedCallback === 'function') {
        onUnauthorizedCallback();
      }
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },
  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },
  getMe: async () => {
    const { data } = await api.get('/auth/me');
    return data;
  },
  logout: async () => {
    const { data } = await api.post('/auth/logout');
    return data;
  },
};

export const projectsApi = {
  list: async () => {
    const { data } = await api.get('/projects');
    return data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/projects/${id}`);
    return data;
  },
  create: async (payload) => {
    const { data } = await api.post('/projects', payload);
    return data;
  },
  update: async (id, payload) => {
    const { data } = await api.put(`/projects/${id}`, payload);
    return data;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/projects/${id}`);
    return data;
  },
  listDevelopers: async () => {
    const { data } = await api.get('/projects/developers');
    return data;
  },
  addMember: async (projectId, userId) => {
    const { data } = await api.post(`/projects/${projectId}/members`, { userId });
    return data;
  },
  removeMember: async (projectId, userId) => {
    const { data } = await api.delete(`/projects/${projectId}/members/${userId}`);
    return data;
  },
};

export const tasksApi = {
  list: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const { data } = await api.get('/tasks', { params: cleanParams });
    return data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/tasks/${id}`);
    return data;
  },
  create: async (payload) => {
    const { data } = await api.post('/tasks', payload);
    return data;
  },
  update: async (id, payload) => {
    const { data } = await api.put(`/tasks/${id}`, payload);
    return data;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/tasks/${id}`);
    return data;
  },
};

export const issuesApi = {
  list: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const { data } = await api.get('/issues', { params: cleanParams });
    return data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/issues/${id}`);
    return data;
  },
  create: async (payload) => {
    const { data } = await api.post('/issues', payload);
    return data;
  },
  update: async (id, payload) => {
    const { data } = await api.put(`/issues/${id}`, payload);
    return data;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/issues/${id}`);
    return data;
  },
};

export const dashboardApi = {
  getStats: async () => {
    const { data } = await api.get('/dashboard');
    return data;
  },
};

export default api;
