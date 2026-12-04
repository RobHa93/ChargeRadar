import type { ConnectorType, PowerType } from '@chargeradar/shared';
import { ChipRadioGroup, ToggleChip } from '../../components/Chips';
import { CONNECTOR_LABEL } from '../../utils/format';
import { RadiusPicker } from '../search/RadiusPicker';
import type { RadiusKm } from '../search/searchParams';
import { NO_FILTERS, type StationFilters } from './filterStations';

const POWER_OPTIONS = [
  { value: 0, label: 'Alle' },
  { value: 11, label: 'ab 11 kW' },
  { value: 22, label: 'ab 22 kW' },
  { value: 50, label: 'ab 50 kW' },
  { value: 150, label: 'ab 150 kW' },
] as const;

const PRICE_OPTIONS = [
  { value: 0, label: 'Alle' },
  { value: 0.4, label: 'bis 0.40' },
  { value: 0.5, label: 'bis 0.50' },
  { value: 0.6, label: 'bis 0.60' },
  { value: 0.7, label: 'bis 0.70' },
] as const;

const CONNECTORS: ConnectorType[] = ['TYPE_2', 'CCS', 'CHADEMO', 'TYPE_1', 'TESLA', 'DOMESTIC'];
const POWER_TYPES: PowerType[] = ['AC', 'DC'];

interface FilterPanelProps {
  filters: StationFilters;
  onChange: (filters: StationFilters) => void;
  operators: string[];
  pricesAvailable: boolean;
  radiusKm: RadiusKm;
  onRadiusChange: (radius: RadiusKm) => void;
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

export function FilterPanel({
  filters,
  onChange,
  operators,
  pricesAvailable,
  radiusKm,
  onRadiusChange,
}: FilterPanelProps) {
  const set = (patch: Partial<StationFilters>) => onChange({ ...filters, ...patch });

  return (
    <div id="filter-panel" className="space-y-5 border-b border-line px-5 py-5">
      <RadiusPicker value={radiusKm} onChange={onRadiusChange} inlineLegend={false} />

      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm font-medium">Nur Stationen mit freiem Ladepunkt</span>
        <input
          type="checkbox"
          checked={filters.onlyAvailable}
          onChange={(event) => set({ onlyAvailable: event.target.checked })}
          className="size-5 accent-petrol"
        />
      </label>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Stromart</legend>
        <div className="flex flex-wrap gap-2">
          {POWER_TYPES.map((type) => (
            <ToggleChip
              key={type}
              pressed={filters.powerTypes.includes(type)}
              onToggle={() => set({ powerTypes: toggle(filters.powerTypes, type) })}
            >
              {type === 'AC' ? 'AC (Wechselstrom)' : 'DC (Schnellladen)'}
            </ToggleChip>
          ))}
        </div>
      </fieldset>

      <ChipRadioGroup
        legend="Ladeleistung"
        options={POWER_OPTIONS}
        value={filters.minPowerKw ?? 0}
        onChange={(kw) => set({ minPowerKw: kw === 0 ? null : kw })}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Stecker</legend>
        <div className="flex flex-wrap gap-2">
          {CONNECTORS.map((type) => (
            <ToggleChip
              key={type}
              pressed={filters.connectorTypes.includes(type)}
              onToggle={() => set({ connectorTypes: toggle(filters.connectorTypes, type) })}
            >
              {CONNECTOR_LABEL[type]}
            </ToggleChip>
          ))}
        </div>
      </fieldset>

      {pricesAvailable && (
        <div>
          <ChipRadioGroup
            legend="Energiepreis (CHF/kWh)"
            options={PRICE_OPTIONS}
            value={filters.maxPricePerKwh ?? 0}
            onChange={(chf) => set({ maxPricePerKwh: chf === 0 ? null : chf })}
          />
          <p className="mt-1.5 text-xs text-ink-muted">
            Nur ein Teil der Betreiber veröffentlicht Preise. Mit Preisfilter fallen Stationen ohne
            Preisangabe weg.
          </p>
        </div>
      )}

      <details className="group">
        <summary className="cursor-pointer text-sm font-medium">
          Betreiber
          {filters.operators.length > 0 && (
            <span className="text-ink-muted"> ({filters.operators.length} gewählt)</span>
          )}
        </summary>
        <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
          {operators.map((operator) => (
            <label key={operator} className="flex cursor-pointer items-center gap-3 py-1 text-sm">
              <input
                type="checkbox"
                checked={filters.operators.includes(operator)}
                onChange={() => set({ operators: toggle(filters.operators, operator) })}
                className="size-4 accent-petrol"
              />
              {operator}
            </label>
          ))}
        </div>
      </details>

      <button
        type="button"
        onClick={() => onChange(NO_FILTERS)}
        className="text-sm font-medium text-petrol underline underline-offset-2"
      >
        Filter zurücksetzen
      </button>
    </div>
  );
}
