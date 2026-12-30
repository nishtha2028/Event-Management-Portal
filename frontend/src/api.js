import axios from 'axios';

/** The browser's IANA time zone, e.g. "Asia/Kolkata". Sent on every request. */
export const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const TOKEN_KEY = 'eventPortalToken';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['X-Timezone'] = timezone;
  return config;
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    // A 401 on any call other than login means the session is gone (expired or replaced by another login).
    if (status === 401 && !err.config.url.endsWith('/auth/login')) {
      onUnauthorized(err.response.data);
    }
    return Promise.reject(err);
  },
);

/** Turn an API/axios error into a readable message (includes per-field validation errors). */
export const errorMessage = (err) => {
  const data = err.response?.data;
  if (!data) return err.message || 'Network error';
  if (Array.isArray(data.errors) && data.errors.length) {
    return data.errors.map((e) => e.message).join('. ');
  }
  return data.message || 'Something went wrong';
};

export default api;
