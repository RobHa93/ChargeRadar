import type { StationSummary } from '@chargeradar/shared';
import { StatusIcon } from '../../components/StatusIcon';
import { formatDistance, formatEnergyPrice, formatPower, STATUS_LABEL } from '../../utils/format';

interface StationListItemProps {
  station: StationSummary;
  onSelect: (id: string) => void;
}

export function StationListItem({ station, onSelect }: StationListItemProps) {
  const price = station.price && formatEnergyPrice(station.price);
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(station.id)}
        className="grid w-full grid-cols-[auto_1fr_auto] gap-x-3 px-5 py-4 text-left transition-colors hover:bg-surface focus-visible:bg-surface"
      >
        <StatusIcon status={station.status} className="mt-0.5 size-5" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{station.name}</span>
          <span className="block truncate text-sm text-ink-muted">{station.operator}</span>
        </span>
        <span className="text-sm font-medium text-ink-muted">
          {formatDistance(station.distanceKm)}
        </span>

        <span className="col-start-2 col-end-4 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>
            <span className="sr-only">{STATUS_LABEL[station.status]}, </span>
            {station.availableCount} von {station.evseCount} frei
          </span>
          <span>
            {station.maxPowerKw === null ? 'Leistung unbekannt' : formatPower(station.maxPowerKw)}
          </span>
          {station.powerTypes.length > 0 && <span>{station.powerTypes.join(' und ')}</span>}
          {price && <span className="font-medium text-petrol">ab {price}</span>}
        </span>
      </button>
    </li>
  );
}
