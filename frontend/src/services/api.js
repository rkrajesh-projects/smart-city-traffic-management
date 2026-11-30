const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'sctm_access_token';
const USER_STORAGE_KEY = 'sctm_user';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredSession(token, user) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearStoredSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function request(path, options = {}) {
  const { method = 'GET', body, params, auth = true } = options;
  let url = `${API_BASE_URL}${path}`;

  if (params) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        search.append(key, String(value));
      }
    });
    const qs = search.toString();
    if (qs) url += `?${qs}`;
  }

  const headers = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    throw new ApiError(
      `Unable to reach backend API at ${API_BASE_URL}. Ensure FastAPI is running.`,
      0,
      networkErr?.message || 'Network error'
    );
  }

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const detail =
      data?.detail && typeof data.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((item) => item.msg || JSON.stringify(item)).join('; ')
          : `Request failed with status ${response.status}`;

    if (response.status === 401 && auth && unauthorizedHandler) {
      unauthorizedHandler(detail);
    }
    throw new ApiError(detail, response.status, data?.detail);
  }

  return data;
}

export const api = {
  health: () => request('/health', { auth: false }),

  // Auth
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),

  // Dashboard
  getDashboardSummary: () => request('/dashboard/summary'),

  // Traffic Locations & Monitoring
  listLocations: (params) => request('/traffic/locations', { params }),
  getLocation: (id) => request(`/traffic/locations/${id}`),
  createLocation: (payload) => request('/traffic/locations', { method: 'POST', body: payload }),
  updateLocation: (id, payload) =>
    request(`/traffic/locations/${id}`, { method: 'PATCH', body: payload }),
  deleteLocation: (id) => request(`/traffic/locations/${id}`, { method: 'DELETE' }),
  listReadings: (params) => request('/traffic/readings', { params }),
  createReading: (payload) => request('/traffic/readings', { method: 'POST', body: payload }),
  simulateTraffic: (payload = {}) =>
    request('/traffic/simulate', { method: 'POST', body: payload }),

  // Incidents
  listIncidents: (params) => request('/incidents', { params }),
  getIncident: (id) => request(`/incidents/${id}`),
  createIncident: (payload) => request('/incidents', { method: 'POST', body: payload }),
  updateIncidentStatus: (id, payload) =>
    request(`/incidents/${id}/status`, { method: 'PATCH', body: payload }),
  deleteIncident: (id) => request(`/incidents/${id}`, { method: 'DELETE' }),

  // Predictions
  predictCongestion: (payload) =>
    request('/predictions/predict', { method: 'POST', body: payload }),
  getPredictionHistory: (params) => request('/predictions/history', { params }),
  getModelMetrics: () => request('/predictions/metrics'),

  // Notifications
  listNotifications: (params) => request('/notifications', { params }),
  markNotificationRead: (id) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request('/notifications/read-all', { method: 'POST' }),
};
