import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

// Empty in dev (Vite proxies /api and /uploads); set VITE_API_ORIGIN when the API is on another host.
export const API_ORIGIN: string = import.meta.env.VITE_API_ORIGIN ?? '';

export const api = axios.create({ baseURL: `${API_ORIGIN}/api`, withCredentials: true });

const NO_RETRY = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];
let refreshing: Promise<unknown> | null = null;

// Access tokens are short-lived; on a 401 try one silent refresh, then replay the request.
api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const cfg = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status === 401 && cfg && !cfg._retry && !NO_RETRY.includes(cfg.url ?? '')) {
      cfg._retry = true;
      refreshing ??= api.post('/auth/refresh').finally(() => {
        refreshing = null;
      });
      try {
        await refreshing;
        return api(cfg);
      } catch {
        window.dispatchEvent(new Event('auth:expired'));
      }
    }
    return Promise.reject(error);
  },
);

export const errorMessage = (e: unknown, fallback = 'Something went wrong. Please try again.') => {
  if (axios.isAxiosError(e)) {
    if (!e.response) return 'Cannot reach the server. Check your connection and try again.';
    return (e.response.data as { message?: string })?.message ?? fallback;
  }
  return e instanceof Error ? e.message : fallback;
};

export const assetUrl = (path?: string | null) => (!path ? undefined : path.startsWith('http') ? path : `${API_ORIGIN}${path}`);
