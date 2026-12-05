import type { ClientConfig } from '@chargeradar/shared';
import { api } from '../services/api';
import { useAsync } from './useAsync';

/** Used until /api/config answers, and if it fails: the server default. */
export const DEFAULT_CLIENT_CONFIG: ClientConfig = {
  tiles: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
    maxZoom: 18,
  },
};

export function useClientConfig(): ClientConfig {
  return useAsync('config', api.config).data ?? DEFAULT_CLIENT_CONFIG;
}
