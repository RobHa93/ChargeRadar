import type { ConnectorType, Price, StationStatus } from '@chargeradar/shared';

const chf = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });

export const STATUS_LABEL: Record<StationStatus, string> = {
  available: 'Verfügbar',
  occupied: 'Belegt',
  outOfService: 'Ausser Betrieb',
  unknown: 'Status unbekannt',
};

export const CONNECTOR_LABEL: Record<ConnectorType, string> = {
  TYPE_2: 'Typ 2',
  CCS: 'CCS',
  CHADEMO: 'CHAdeMO',
  TYPE_1: 'Typ 1',
  TESLA: 'Tesla',
  DOMESTIC: 'Haushalt',
};

export const NOT_AVAILABLE = 'nicht verfügbar';

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${oneDecimal.format(km)} km`;
}

export function formatPower(kw: number | null): string {
  return kw === null ? NOT_AVAILABLE : `${oneDecimal.format(kw)} kW`;
}

export function formatChf(amount: number): string {
  return `CHF ${chf.format(amount)}`;
}

/** "CHF 0.53/kWh" plus the VAT note when the source gave no VAT rate. */
export function formatEnergyPrice(price: Price): string | null {
  if (price.energyPerKwh === null) return null;
  return `${formatChf(price.energyPerKwh)}/kWh${price.vatIncluded ? '' : ' exkl. MwSt.'}`;
}

/** Additional fees in plain words, e.g. "Standgebühr CHF 6.00/h ab 4 h". */
export function describeFees(price: Price): string[] {
  const vat = price.vatIncluded ? '' : ' exkl. MwSt.';
  const fees = price.timeFees.map((fee) => {
    const label = fee.kind === 'parking' ? 'Parkgebühr' : 'Zeitgebühr';
    const from = fee.afterMinutes > 0 ? ` ab ${formatDuration(fee.afterMinutes)}` : '';
    return `${label} ${formatChf(fee.perHour)}/h${from}${vat}`;
  });
  if (price.sessionFee !== null) fees.unshift(`Startgebühr ${formatChf(price.sessionFee)}${vat}`);
  return fees;
}

function formatDuration(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} Min.`;
}

// Swiss local time, independent of the visitor's or the test machine's time zone.
const TIME_ZONE = 'Europe/Zurich';
const time = new Intl.DateTimeFormat('de-CH', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
});
const date = new Intl.DateTimeFormat('de-CH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
});

/** "14:58" for today, "3.12.2026, 14:58" otherwise. */
export function formatTimestamp(iso: string, now: Date = new Date()): string {
  const value = new Date(iso);
  const sameDay = date.format(value) === date.format(now);
  return sameDay ? time.format(value) : `${date.format(value)}, ${time.format(value)}`;
}
