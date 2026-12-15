import { describe, expect, it } from 'vitest';
import {
  defaultPricePerPerson,
  effectivePricePerPerson,
  formatPricePerPerson,
  isKnownFiveASideLocation,
} from './locations';

describe('campi noti e quota', () => {
  it('riconosce Innaro/Zeus/Maracanà case-insensitive e con prefissi', () => {
    expect(isKnownFiveASideLocation('Da Innaro')).toBe(true);
    expect(isKnownFiveASideLocation('ZEUS')).toBe(true);
    expect(isKnownFiveASideLocation('maracana')).toBe(true);
    expect(isKnownFiveASideLocation('Maracanà')).toBe(true);
    expect(isKnownFiveASideLocation('Campo comunale')).toBe(false);
    expect(defaultPricePerPerson('Da Innaro')).toBe(6);
  });

  it('quota salvata modificabile vince, altro campo senza quota non mostrato', () => {
    expect(effectivePricePerPerson({ location: 'Innaro' })).toBe(6);
    expect(effectivePricePerPerson({ location: 'Innaro', pricePerPerson: 7.5 })).toBe(7.5);
    expect(effectivePricePerPerson({ location: 'Altro campo' })).toBeUndefined();
    expect(formatPricePerPerson({ location: 'Zeus' }, 10)).toBe(
      '6€ a persona • totale stimato 60€ (10 persone)',
    );
    expect(formatPricePerPerson({ location: 'Altro campo' }, 10)).toBeNull();
  });
});
