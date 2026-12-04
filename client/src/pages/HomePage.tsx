import type { LocationSuggestion } from '@chargeradar/shared';
import { LoaderCircle, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Logo } from '../components/Logo';
import { SourceNote } from '../components/SourceNote';
import { RadarRings } from '../features/search/RadarRings';
import { RadiusPicker } from '../features/search/RadiusPicker';
import { SearchBox } from '../features/search/SearchBox';
import { DEFAULT_RADIUS, mapUrl, type RadiusKm } from '../features/search/searchParams';
import { useGeolocation } from '../features/search/useGeolocation';

export function HomePage() {
  const navigate = useNavigate();
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(DEFAULT_RADIUS);
  const { locate, locating, error: locationError } = useGeolocation();

  function showMap(location: LocationSuggestion) {
    navigate(mapUrl({ center: location.coordinates, radiusKm, label: location.label }));
  }

  async function searchAtCurrentPosition() {
    const center = await locate();
    if (center) navigate(mapUrl({ center, radiusKm, label: 'Mein Standort' }));
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-5 py-5 sm:px-8">
        <Logo />
      </header>

      <main className="flex flex-1 items-center px-5 pb-12 sm:px-8">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-16">
          <div>
            <RadarRings selected={radiusKm} className="mb-6 size-28 lg:hidden" />
            <h1 className="text-display font-semibold text-balance">
              Freie Ladestationen in deiner Nähe
            </h1>
            <p className="mt-4 max-w-md text-lg text-pretty text-ink-muted">
              Live-Verfügbarkeit aus den offiziellen Daten des Bundesamts für Energie.
            </p>

            <div className="mt-10 max-w-xl">
              <SearchBox onSelect={showMap} />
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                <RadiusPicker value={radiusKm} onChange={setRadiusKm} />
                <button
                  type="button"
                  onClick={searchAtCurrentPosition}
                  disabled={locating}
                  className="-ml-3 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-petrol hover:bg-petrol-tint disabled:opacity-60"
                >
                  {locating ? (
                    <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  ) : (
                    <LocateFixed aria-hidden className="size-4" />
                  )}
                  Meinen Standort verwenden
                </button>
              </div>
              <p role="alert" className="mt-3 max-w-md text-sm text-status-busy empty:hidden">
                {locationError}
              </p>
            </div>
          </div>

          <RadarRings
            selected={radiusKm}
            className="hidden w-full max-w-[34rem] justify-self-center lg:block"
          />
        </div>
      </main>

      <footer className="px-5 pb-6 sm:px-8">
        <SourceNote className="mx-auto max-w-6xl" />
      </footer>
    </div>
  );
}
