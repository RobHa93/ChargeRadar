import type { Price, TimeFee } from '@chargeradar/shared';

// Subset of the OCPI 2.3 Tariff object that the price evaluation needs.
export interface OcpiPriceComponent {
  type: string;
  price: number;
  /** VAT in percent. Absent means the source did not say, not that there is none. */
  vat?: number | null | undefined;
}

export interface OcpiRestrictions {
  start_time?: string | undefined;
  end_time?: string | undefined;
  start_date?: string | undefined;
  end_date?: string | undefined;
  day_of_week?: string[] | undefined;
  min_duration?: number | undefined;
  max_duration?: number | undefined;
  min_kwh?: number | undefined;
  max_kwh?: number | undefined;
  min_power?: number | undefined;
  max_power?: number | undefined;
  min_current?: number | undefined;
  max_current?: number | undefined;
  reservation?: string | undefined;
}

export interface OcpiTariffElement {
  price_components: OcpiPriceComponent[];
  restrictions?: OcpiRestrictions | null | undefined;
}

export interface OcpiTariff {
  currency: string;
  tax_included?: string | undefined;
  start_date_time?: string | undefined;
  end_date_time?: string | undefined;
  elements: OcpiTariffElement[];
  last_updated: string;
}

const TIME_ZONE = 'Europe/Zurich';

interface LocalClock {
  weekday: string; // MONDAY … SUNDAY, as in OCPI day_of_week
  minutes: number; // minutes since local midnight
  date: string; // YYYY-MM-DD
}

/**
 * Evaluates an OCPI tariff for a session starting at `now` (Swiss local time).
 *
 * OCPI rule: per price component type, the first element whose restrictions match applies.
 * The energy price and session fee are taken at session start (0 minutes, 0 kWh); time-based
 * fees are listed with the session duration from which they apply.
 * Returns null when the tariff is not in CHF, not valid now, or has no applicable component.
 */
export function evaluateTariff(tariff: OcpiTariff, now: Date): Price | null {
  if (tariff.currency !== 'CHF' || !isValidAt(tariff, now)) return null;

  const clock = localClock(now);
  const elements = tariff.elements.filter(
    (element) =>
      matchesClock(element.restrictions, clock) && !hasUnsupportedRestriction(element.restrictions),
  );

  const energy = componentAt(elements, 'ENERGY', 0);
  const flat = componentAt(elements, 'FLAT', 0);
  const chargingFees = feeSchedule(elements, 'TIME');
  const parkingFees = feeSchedule(elements, 'PARKING_TIME');
  const used = [
    energy,
    flat,
    ...chargingFees.map((f) => f.component),
    ...parkingFees.map((f) => f.component),
  ].filter((c): c is OcpiPriceComponent => c !== undefined);
  if (used.length === 0) return null;

  // Prices are excl. VAT unless the source says otherwise. Add VAT only when every used
  // component carries a rate; otherwise show all amounts consistently excl. VAT.
  const taxIncluded = tariff.tax_included === 'YES';
  const vatIncluded = taxIncluded || used.every((c) => typeof c.vat === 'number');
  const amount = (c: OcpiPriceComponent) =>
    round(taxIncluded || !vatIncluded ? c.price : c.price * (1 + (c.vat ?? 0) / 100));

  const timeFees: TimeFee[] = [
    ...chargingFees.map((f) => ({
      kind: 'charging' as const,
      perHour: amount(f.component),
      afterMinutes: f.afterMinutes,
    })),
    ...parkingFees.map((f) => ({
      kind: 'parking' as const,
      perHour: amount(f.component),
      afterMinutes: f.afterMinutes,
    })),
  ];

  return {
    currency: 'CHF',
    energyPerKwh: energy ? amount(energy) : null,
    vatIncluded,
    sessionFee: flat && flat.price > 0 ? amount(flat) : null,
    timeFees,
    updatedAt: tariff.last_updated,
  };
}

function isValidAt(tariff: OcpiTariff, now: Date): boolean {
  const time = now.getTime();
  if (tariff.start_date_time && Date.parse(tariff.start_date_time) > time) return false;
  if (tariff.end_date_time && Date.parse(tariff.end_date_time) <= time) return false;
  return true;
}

const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function localClock(now: Date): LocalClock {
  const parts = Object.fromEntries(clockFormat.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    weekday: String(parts.weekday).toUpperCase(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

function toMinutes(hhmm: string): number {
  const [hours = 0, minutes = 0] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

function matchesClock(r: OcpiRestrictions | null | undefined, clock: LocalClock): boolean {
  if (!r) return true;
  if (r.day_of_week?.length && !r.day_of_week.includes(clock.weekday)) return false;
  if (r.start_date && clock.date < r.start_date) return false;
  if (r.end_date && clock.date >= r.end_date) return false;
  return matchesTimeOfDay(r.start_time, r.end_time, clock.minutes);
}

/** end_time is exclusive; a start after the end means the window runs past midnight. */
function matchesTimeOfDay(
  start: string | undefined,
  end: string | undefined,
  now: number,
): boolean {
  const from = start === undefined ? undefined : toMinutes(start);
  const to = end === undefined ? undefined : toMinutes(end);
  if (from !== undefined && to !== undefined) {
    if (from === to) return true;
    return from < to ? now >= from && now < to : now >= from || now < to;
  }
  if (from !== undefined) return now >= from;
  if (to !== undefined) return now < to;
  return true;
}

// shortcut: elements limited by charging power, current or reservation are skipped, because the
// app does not know the car's power. Rare in the BFE data (3 tariffs, 12/2026); evaluate per
// connector power if that grows.
function hasUnsupportedRestriction(r: OcpiRestrictions | null | undefined): boolean {
  if (!r) return false;
  return [r.min_power, r.max_power, r.min_current, r.max_current, r.reservation].some(
    (v) => v !== undefined,
  );
}

/** First component of `type` in an element valid at `durationSeconds` into a session with 0 kWh. */
function componentAt(
  elements: OcpiTariffElement[],
  type: string,
  durationSeconds: number,
): OcpiPriceComponent | undefined {
  for (const element of elements) {
    const component = element.price_components.find((c) => c.type === type);
    if (component && matchesSession(element.restrictions, durationSeconds)) return component;
  }
  return undefined;
}

function matchesSession(r: OcpiRestrictions | null | undefined, durationSeconds: number): boolean {
  if (!r) return true;
  if (r.min_duration !== undefined && durationSeconds < r.min_duration) return false;
  if (r.max_duration !== undefined && durationSeconds >= r.max_duration) return false;
  if (r.min_kwh !== undefined && r.min_kwh > 0) return false;
  if (r.max_kwh !== undefined && r.max_kwh <= 0) return false;
  return true;
}

/** Hourly fees of `type` over the session: one entry per duration threshold where the rate changes. */
function feeSchedule(
  elements: OcpiTariffElement[],
  type: string,
): { component: OcpiPriceComponent; afterMinutes: number }[] {
  const thresholds = new Set([0]);
  for (const { restrictions: r } of elements) {
    if (r?.min_duration !== undefined) thresholds.add(r.min_duration);
    if (r?.max_duration !== undefined) thresholds.add(r.max_duration);
  }

  const schedule: { component: OcpiPriceComponent; afterMinutes: number }[] = [];
  let previousPrice = 0;
  for (const seconds of [...thresholds].sort((a, b) => a - b)) {
    const component = componentAt(elements, type, seconds);
    const price = component?.price ?? 0;
    if (component && price > 0 && price !== previousPrice) {
      schedule.push({ component, afterMinutes: Math.round(seconds / 60) });
    }
    previousPrice = price;
  }
  return schedule;
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
