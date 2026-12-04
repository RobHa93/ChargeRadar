import type { ClientConfig, Coordinates, StationSummary } from '@chargeradar/shared';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.css';
import { useEffect, useMemo } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { STATUS_LABEL } from '../../utils/format';
import { clusterIcon, markerIcon } from './markerIcon';

const DATA_ATTRIBUTION =
  'Daten: <a href="https://opendata.swiss/de/dataset/ladestationen-fuer-elektroautos" target="_blank" rel="noopener">BFE</a>';
const SELECTED_MIN_ZOOM = 15;
// SVG attributes set by Leaflet do not resolve CSS variables; same value as --color-petrol.
const PETROL = '#0e5e6f';
/** The swisstopo grey map is dense at city zoom levels; fading it lets the status markers stand out. */
const TILE_OPACITY = 0.55;

interface StationMapProps {
  center: Coordinates;
  radiusKm: number;
  stations: StationSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  tiles: ClientConfig['tiles'];
}

export function StationMap({
  center,
  radiusKm,
  stations,
  selectedId,
  onSelect,
  tiles,
}: StationMapProps) {
  const selected = stations.find((s) => s.id === selectedId);
  // The selected station is drawn outside the cluster group, so it is never hidden in a cluster.
  const clustered = useMemo(
    () => stations.filter((s) => s.id !== selectedId),
    [stations, selectedId],
  );

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={12}
      minZoom={7}
      maxBounds={[
        [45.4, 5.4],
        [48.2, 11],
      ]}
      className="size-full"
    >
      <TileLayer
        url={tiles.url}
        attribution={`${tiles.attribution} | ${DATA_ATTRIBUTION}`}
        maxZoom={tiles.maxZoom}
        opacity={TILE_OPACITY}
      />
      <Circle
        center={[center.lat, center.lng]}
        radius={radiusKm * 1000}
        pathOptions={{ color: PETROL, weight: 1.5, dashArray: '6 6', fillOpacity: 0.04 }}
        interactive={false}
      />
      <MarkerClusterGroup
        chunkedLoading
        iconCreateFunction={clusterIcon}
        showCoverageOnHover={false}
        maxClusterRadius={50}
      >
        {clustered.map((station) => (
          <StationMarker key={station.id} station={station} selected={false} onSelect={onSelect} />
        ))}
      </MarkerClusterGroup>
      {selected && <StationMarker station={selected} selected onSelect={onSelect} />}
      <FitSearchArea center={center} radiusKm={radiusKm} />
      <FocusStation station={selected} />
    </MapContainer>
  );
}

function StationMarker({
  station,
  selected,
  onSelect,
}: {
  station: StationSummary;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <Marker
      position={[station.coordinates.lat, station.coordinates.lng]}
      icon={markerIcon(station.status, selected)}
      title={`${station.name}: ${STATUS_LABEL[station.status]}`}
      alt={`${station.name}: ${STATUS_LABEL[station.status]}`}
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={{ click: () => onSelect(station.id) }}
    />
  );
}

/** Shows the whole search circle whenever the search changes. */
function FitSearchArea({ center, radiusKm }: { center: Coordinates; radiusKm: number }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000), {
      padding: [16, 16],
    });
  }, [map, center.lat, center.lng, radiusKm]);
  return null;
}

function FocusStation({ station }: { station: StationSummary | undefined }) {
  const map = useMap();
  const lat = station?.coordinates.lat;
  const lng = station?.coordinates.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    const zoom = Math.max(map.getZoom(), SELECTED_MIN_ZOOM);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      map.setView([lat, lng], zoom);
    else map.flyTo([lat, lng], zoom, { duration: 0.6 });
  }, [map, lat, lng]);
  return null;
}
