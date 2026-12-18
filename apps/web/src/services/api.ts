import { env } from '@/config/env';
import { createApiClient } from './apiClient';

export const api = createApiClient({ baseUrl: env.VITE_API_BASE_URL });
