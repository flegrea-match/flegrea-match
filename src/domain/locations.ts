import type { MatchRecord } from './types.js';

/** Campi calcio a 5 noti: quota standard 6€ a persona. */
export const KNOWN_FIELD_PRICE_PER_PERSON = 6;

function normalizeLocation(location: string): string {
  return location
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isKnownFiveASideLocation(location: string): boolean {
  const normalized = normalizeLocation(location);
  return (
    normalized.includes('innaro') ||
    normalized.includes('zeus') ||
    normalized.includes('maracana')
  );
}

export function defaultPricePerPerson(location: string): number | undefined {
  return isKnownFiveASideLocation(location) ? KNOWN_FIELD_PRICE_PER_PERSON : undefined;
}

/**
 * Quota mostrata: pricePerPerson salvato se presente; per partite vecchie
 * ai tre campi noti default 6€. Altro campo senza quota = non mostrata.
 */
export function effectivePricePerPerson(
  match: Pick<MatchRecord, 'location' | 'pricePerPerson'>,
): number | undefined {
  if (
    typeof match.pricePerPerson === 'number' &&
    Number.isFinite(match.pricePerPerson) &&
    match.pricePerPerson > 0
  ) {
    return match.pricePerPerson;
  }
  return defaultPricePerPerson(match.location);
}

export function formatEuro(value: number): string {
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}€`;
}

export function formatPricePerPerson(
  match: Pick<MatchRecord, 'location' | 'pricePerPerson'>,
  peopleCount?: number,
): string | null {
  const price = effectivePricePerPerson(match);
  if (!price) return null;
  const total =
    peopleCount && peopleCount > 0
      ? ` • totale stimato ${formatEuro(price * peopleCount)} (${peopleCount} persone)`
      : '';
  return `${formatEuro(price)} a persona${total}`;
}
