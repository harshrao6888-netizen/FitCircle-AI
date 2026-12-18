import { getEnv } from '@/config/env';
import { createApiClient, type ApiClient } from './apiClient';
import { getAccessToken, logout } from './auth';

let client: ApiClient | undefined;

export function getApi(): ApiClient {
  client ??= createApiClient({
    baseUrl: getEnv().VITE_API_BASE_URL,
    getToken: getAccessToken,
    // A 401 means the session is no longer valid: sign out and send the user to login.
    onUnauthorized: async () => {
      await logout().catch(() => undefined);
      if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
    },
  });
  return client;
}
