import type { LocationSuggestion } from '@chargeradar/shared';
import { ChevronDown, ChevronUp, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Logo } from '../components/Logo';
import { SourceNote } from '../components/SourceNote';
import { StationMap } from '../features/map/StationMap';
import { SearchBox } from '../features/search/SearchBox';
import {
  mapUrl,
  parseMapSearch,
  type MapSearch,
  type RadiusKm,
} from '../features/search/searchParams';
import { FilterPanel } from '../features/stations/FilterPanel';
import {
  countActiveFilters,
  filterStations,
  hasPrices,
  NO_FILTERS,
  operatorsOf,
  sortStations,
  type SortKey,
  type StationFilters,
} from '../features/stations/filterStations';
import { StationDetail } from '../features/stations/StationDetail';
import { StationList, StationListSkeleton } from '../features/stations/StationList';
import { useAsync } from '../hooks/useAsync';
import { useClientConfig } from '../hooks/useClientConfig';
import { api } from '../services/api';
import { formatTimestamp } from '../utils/format';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'distance', label: 'Nächste' },
  { value: 'availability', label: 'Freie zuerst' },
  { value: 'power', label: 'Schnellste' },
  { value: 'price', label: 'Günstigste' },
];

export function MapPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const search = parseMapSearch(params);
  const selectedId = params.get('station');
  const { tiles } = useClientConfig();

  const [filters, setFilters] = useState<StationFilters>(NO_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>('distance');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);

  const requestKey = search ? `${search.center.lat},${search.center.lng},${search.radiusKm}` : null;
  const result = useAsync(requestKey, async (signal) => {
    if (!search) throw new Error('No search position');
    return api.stations(search.center.lat, search.center.lng, search.radiusKm, signal);
  });
  const all = useMemo(() => result.data?.stations ?? [], [result.data]);
  const visible = useMemo(
    () => sortStations(filterStations(all, filters), sortKey),
    [all, filters, sortKey],
  );

  useEffect(() => {
    document.title = search?.label ? `${search.label}: Ladestationen – ChargeRadar` : 'ChargeRadar';
  }, [search?.label]);

  if (!search) return <Navigate to="/" replace />;

  const goTo = (next: MapSearch, replace = false) => navigate(mapUrl(next), { replace });
  // The selected station lives in the URL, so a detail view can be shared and survives a reload.
  const showStation = (id: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('station', id);
      else next.delete('station');
      return next;
    });
  const select = (id: string) => {
    showStation(id);
    setSheetExpanded(true);
  };
  const closeDetail = () => showStation(null);
  const searchPlace = (location: LocationSuggestion) =>
    goTo({ center: location.coordinates, radiusKm: search.radiusKm, label: location.label });
  const changeRadius = (radiusKm: RadiusKm) => goTo({ ...search, radiusKm }, true);

  const activeFilters = countActiveFilters(filters);
  const nextRadius = ([5, 10, 20, 50] as const).find((r) => r > search.radiusKm);

  return (
    <div className="h-dvh lg:flex">
      <aside className="contents lg:flex lg:w-[27rem] lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-paper">
        {/* Mobile: floating over the map. Desktop: top of the side panel. */}
        <div className="fixed inset-x-3 top-3 z-[1100] lg:static lg:space-y-4 lg:px-5 lg:pt-5 lg:pb-4">
          <div className="hidden lg:block">
            <Logo />
          </div>
          <SearchBox
            key={search.label}
            initialValue={search.label}
            onSelect={searchPlace}
            size="compact"
          />
        </div>

        {/* Mobile: bottom sheet. Desktop: the rest of the side panel. */}
        <section
          aria-label="Ergebnisse"
          className={`fixed inset-x-0 bottom-0 z-[1100] flex flex-col rounded-t-3xl bg-paper shadow-[0_-8px_24px_rgba(27,42,48,0.14)] transition-[height] duration-300 lg:static lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:shadow-none ${
            sheetExpanded ? 'h-[78dvh]' : 'h-36'
          }`}
        >
          <button
            type="button"
            aria-expanded={sheetExpanded}
            onClick={() => setSheetExpanded((open) => !open)}
            className="flex shrink-0 flex-col items-center gap-1 pt-2 pb-1 text-xs font-medium text-ink-muted lg:hidden"
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-line" />
            <span className="inline-flex items-center gap-1">
              {sheetExpanded ? (
                <ChevronDown aria-hidden className="size-4" />
              ) : (
                <ChevronUp aria-hidden className="size-4" />
              )}
              {sheetExpanded ? 'Mehr Karte zeigen' : 'Liste aufklappen'}
            </span>
          </button>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {result.data?.meta.stale && (
              <p className="mx-5 mt-2 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                Die Daten konnten nicht aktualisiert werden. Angezeigt wird der letzte Stand
                {result.data.meta.statusAt && ` von ${formatTimestamp(result.data.meta.statusAt)}`}.
              </p>
            )}

            {selectedId ? (
              <StationDetail
                key={selectedId}
                stationId={selectedId}
                summary={all.find((s) => s.id === selectedId)}
                onBack={closeDetail}
              />
            ) : (
              <>
                <div className="flex items-center gap-3 px-5 py-3">
                  <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
                    {result.loading ? (
                      'Stationen werden geladen'
                    ) : (
                      <>
                        <span className="font-semibold">
                          {visible.length} {visible.length === 1 ? 'Station' : 'Stationen'}
                        </span>
                        <span className="block truncate text-xs text-ink-muted">
                          im Umkreis von {search.radiusKm} km{activeFilters > 0 && ', gefiltert'}
                        </span>
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    aria-expanded={filtersOpen}
                    aria-controls="filter-panel"
                    onClick={() => {
                      setFiltersOpen((open) => !open);
                      setSheetExpanded(true);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${
                      activeFilters > 0
                        ? 'border-petrol bg-petrol-tint text-petrol'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <SlidersHorizontal aria-hidden className="size-4" />
                    Filter{activeFilters > 0 && ` (${activeFilters})`}
                  </button>
                  <label className="sr-only" htmlFor="sort">
                    Sortieren nach
                  </label>
                  <select
                    id="sort"
                    value={sortKey}
                    onChange={(event) => setSortKey(event.target.value as SortKey)}
                    className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                {filtersOpen && (
                  <FilterPanel
                    filters={filters}
                    onChange={setFilters}
                    operators={operatorsOf(all)}
                    pricesAvailable={hasPrices(all)}
                    radiusKm={search.radiusKm}
                    onRadiusChange={changeRadius}
                  />
                )}

                {result.loading && <StationListSkeleton />}

                {result.error && (
                  <EmptyState
                    text="Die Ladestationen konnten nicht geladen werden."
                    action="Erneut versuchen"
                    onAction={result.reload}
                  />
                )}

                {result.data && visible.length > 0 && (
                  <StationList stations={visible} onSelect={select} />
                )}

                {result.data && visible.length === 0 && all.length > 0 && (
                  <EmptyState
                    text="Keine Station passt zu den gewählten Filtern."
                    action="Filter zurücksetzen"
                    onAction={() => setFilters(NO_FILTERS)}
                  />
                )}

                {result.data && all.length === 0 && (
                  <EmptyState
                    text={`Im Umkreis von ${search.radiusKm} km gibt es keine öffentlichen Ladestationen.`}
                    action={nextRadius && `Umkreis auf ${nextRadius} km erweitern`}
                    onAction={() => nextRadius && changeRadius(nextRadius)}
                  />
                )}
              </>
            )}
            <SourceNote className="px-5 pt-2 pb-6" />
          </div>
        </section>
      </aside>

      <main
        aria-label="Karte"
        className="fixed inset-x-0 top-0 bottom-32 lg:static lg:h-full lg:flex-1"
      >
        <StationMap
          center={search.center}
          radiusKm={search.radiusKm}
          stations={visible}
          selectedId={selectedId}
          onSelect={select}
          tiles={tiles}
        />
      </main>
    </div>
  );
}

function EmptyState({
  text,
  action,
  onAction,
}: {
  text: string;
  action?: string | undefined;
  onAction: () => void;
}) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-ink-muted">{text}</p>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark"
        >
          {action}
        </button>
      )}
    </div>
  );
}
