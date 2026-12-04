import type { ClientConfig } from '@chargeradar/shared';
import { api } from '../services/api';
import { useAsync } from './useAsync';

/** Used until /api/config answers, and if it fails: the server default. */
export const DEFAULT_CLIENT_CONFIG: ClientConfig = {
  tiles: {
    url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg',
    attribution:
      '&copy; <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>',
    maxZoom: 18,
  },
};

export function useClientConfig(): ClientConfig {
  return useAsync('config', api.config).data ?? DEFAULT_CLIENT_CONFIG;
}
