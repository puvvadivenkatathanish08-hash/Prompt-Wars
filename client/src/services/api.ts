import axios, { AxiosError } from 'axios';

export const TOKEN_STORAGE_KEY = 'findmate-auth-token';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Array<{ path: string; message: string }>;

  constructor(
    message: string,
    status = 500,
    code = 'API_ERROR',
    details?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let onUnauthorizedCallback: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: { code?: string; message?: string; details?: Array<{ path: string; message: string }> } }>) => {
    const status = error.response?.status ?? 500;
    const payloadError = error.response?.data?.error;
    const message =
      payloadError?.message || error.message || 'An unexpected network error occurred';
    const code = payloadError?.code || 'NETWORK_ERROR';

    if (status === 401 && onUnauthorizedCallback && !error.config?.url?.includes('/auth/login')) {
      onUnauthorizedCallback();
    }

    return Promise.reject(new ApiError(message, status, code, payloadError?.details));
  }
);
