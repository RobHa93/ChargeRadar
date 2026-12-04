import type { StationStatus } from '@chargeradar/shared';
import L from 'leaflet';

// Symbol per status inside the marker, matching StatusIcon (check, minus, slash, question mark).
const SYMBOL: Record<StationStatus, string> = {
  available: '<path d="M8 12.5l2.7 2.7L16 9.8"/>',
  occupied: '<path d="M8 12h8"/>',
  outOfService: '<path d="M8.5 15.5l7-7"/>',
  unknown: '<path d="M10 9.6a2.1 2.1 0 1 1 2.9 2c-.6.3-.9.8-.9 1.4"/><path d="M12 16h.01"/>',
};

const cache = new Map<string, L.DivIcon>();

export function markerIcon(status: StationStatus, selected: boolean): L.DivIcon {
  const key = `${status}:${selected}`;
  let icon = cache.get(key);
  if (!icon) {
    const size = selected ? 40 : 30;
    icon = L.divIcon({
      className: '',
      html: `<span class="cr-marker cr-marker--${status}${selected ? ' cr-marker--selected' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOL[status]}</svg></span>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
    cache.set(key, icon);
  }
  return icon;
}

export function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 34 : count < 100 ? 40 : 46;
  return L.divIcon({
    className: '',
    html: `<span class="cr-cluster">${count}</span>`,
    iconSize: [size, size],
  });
}
