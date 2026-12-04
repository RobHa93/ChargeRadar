import type {
  DataFreshness,
  Evse,
  Price,
  StationDetail as Detail,
  StationSummary,
} from '@chargeradar/shared';
import { ArrowLeft, Navigation } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Skeleton } from '../../components/Skeleton';
import { StatusBadge, StatusIcon } from '../../components/StatusIcon';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';
import {
  CONNECTOR_LABEL,
  describeFees,
  formatDistance,
  formatEnergyPrice,
  formatPower,
  formatTimestamp,
  NOT_AVAILABLE,
  STATUS_LABEL,
} from '../../utils/format';

interface StationDetailProps {
  stationId: string;
  /** From the result list, so the header shows immediately while the details load. */
  summary: StationSummary | undefined;
  onBack: () => void;
}

export function StationDetail({ stationId, summary, onBack }: StationDetailProps) {
  const { data, error, loading, reload } = useAsync(`station:${stationId}`, (signal) =>
    api.station(stationId, signal),
  );
  const station: Detail | StationSummary | undefined = data?.station ?? summary;
  // The list item that opened the detail is gone; move focus here so keyboard and screen
  // reader users continue in the detail view.
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => articleRef.current?.focus({ preventScroll: true }), []);

  return (
    <article
      ref={articleRef}
      tabIndex={-1}
      aria-labelledby="station-title"
      className="px-5 pt-3 pb-8 focus:outline-none"
    >
      <button
        type="button"
        onClick={onBack}
        className="-ml-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium text-petrol hover:bg-petrol-tint"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Zur Liste
      </button>

      {!station && loading && <DetailSkeleton />}
      {!station && error && (
        <Message>
          Die Station wurde nicht gefunden oder konnte nicht geladen werden.{' '}
          <button type="button" onClick={reload} className="font-medium text-petrol underline">
            Erneut versuchen
          </button>
        </Message>
      )}

      {station && (
        <>
          <header className="mt-4">
            <h2 id="station-title" className="text-2xl leading-tight font-semibold text-balance">
              {station.name}
            </h2>
            <p className="mt-1 text-ink-muted">{station.operator}</p>
            <p className="mt-3">
              {station.address.street}
              <br />
              {station.address.postalCode} {station.address.city}
            </p>
            {'distanceKm' in station && (
              <p className="mt-1 text-sm text-ink-muted">
                {formatDistance(station.distanceKm)} vom Suchort
              </p>
            )}
          </header>

          <div className="mt-5 rounded-2xl bg-surface p-4">
            <StatusBadge status={station.status} />
            <p className="mt-1 text-sm text-ink-muted">
              {station.availableCount} von {station.evseCount} Ladepunkten verfügbar
              {data?.meta.statusAt && <>, Stand {formatTimestamp(data.meta.statusAt)}</>}
            </p>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
            <Fact label="Max. Leistung">{formatPower(station.maxPowerKw)}</Fact>
            <Fact label="Stromart">{station.powerTypes.join(' und ') || NOT_AVAILABLE}</Fact>
            <Fact label="Stecker" wide>
              {station.connectorTypes.map((t) => CONNECTOR_LABEL[t]).join(', ') || NOT_AVAILABLE}
            </Fact>
          </dl>

          <PriceBlock price={station.price} />

          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-petrol font-semibold text-white hover:bg-petrol-dark"
          >
            <Navigation aria-hidden className="size-4" />
            Route in Google Maps planen
          </a>

          <section aria-labelledby="evses-title" className="mt-8">
            <h3 id="evses-title" className="font-semibold">
              Ladepunkte
            </h3>
            {data ? (
              <ul className="mt-2 divide-y divide-line">
                {data.station.evses.map((evse) => (
                  <EvseRow key={evse.id} evse={evse} />
                ))}
              </ul>
            ) : loading ? (
              <Skeleton className="mt-3 h-24" />
            ) : (
              <Message>Die Ladepunkte konnten nicht geladen werden.</Message>
            )}
          </section>

          {data && <FreshnessNote meta={data.meta} />}
        </>
      )}
    </article>
  );
}

function PriceBlock({ price }: { price: Price | null }) {
  const energy = price && formatEnergyPrice(price);
  return (
    <section aria-labelledby="price-title" className="mt-6 border-t border-line pt-5">
      <h3 id="price-title" className="font-semibold">
        Preis
      </h3>
      {price ? (
        <>
          <p className="mt-1 text-xl font-semibold text-petrol">
            {energy ? `ab ${energy}` : 'Energiepreis nicht verfügbar'}
          </p>
          {describeFees(price).map((fee) => (
            <p key={fee} className="text-sm">
              {fee}
            </p>
          ))}
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            {price.vatIncluded && 'Preise inkl. MwSt. '}Angabe des Betreibers, ohne Gewähr. Mit Abo
            oder Ladekarte können andere Preise gelten. Tarif aktualisiert{' '}
            {formatTimestamp(price.updatedAt)}.
          </p>
        </>
      ) : (
        <p className="mt-1 text-ink-muted">
          Der Betreiber veröffentlicht für diese Station keinen Preis. Die Preisauskunft gibt dein
          Ladeanbieter.
        </p>
      )}
    </section>
  );
}

function EvseRow({ evse }: { evse: Evse }) {
  const price = evse.price && formatEnergyPrice(evse.price);
  return (
    <li className="flex items-start gap-3 py-3">
      <StatusIcon status={evse.status} className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">
          {evse.connectorTypes.map((t) => CONNECTOR_LABEL[t]).join(', ') || 'Stecker unbekannt'}
          <span className="font-normal text-ink-muted">
            {', '}
            {formatPower(evse.maxPowerKw)}
            {evse.powerType && `, ${evse.powerType}`}
          </span>
        </p>
        <p className="text-ink-muted">
          {STATUS_LABEL[evse.status]}
          {price && `, ${price}`}
        </p>
        <p className="truncate text-xs text-ink-muted/80">{evse.id}</p>
      </div>
    </li>
  );
}

function Fact({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function FreshnessNote({ meta }: { meta: DataFreshness }) {
  if (!meta.masterDataAt) return null;
  return (
    <p className="mt-6 text-xs text-ink-muted">
      Stammdaten geladen {formatTimestamp(meta.masterDataAt)}.
    </p>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-ink-muted">{children}</p>;
}

function DetailSkeleton() {
  return (
    <div className="mt-4 space-y-3">
      <Skeleton className="h-7 w-3/4" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="mt-6 h-20" />
    </div>
  );
}
