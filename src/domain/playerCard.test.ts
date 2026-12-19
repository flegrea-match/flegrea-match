import { describe, expect, it } from 'vitest';
import firestoreRules from '../../firestore.rules?raw';
import {
  aggregateCardRatings,
  canRateCard,
  cardRatingKindForPlayer,
  computePlayerCard,
  formatCardStars,
  groupCardRatingsByTarget,
  isCompleteCardRating,
  removeCardRating,
  sameCardRatingInput,
  upsertCardRating,
  roundToHalfStar,
  validateCardRatingValues,
  validateCardStars,
  type CardRating,
} from './playerCard';

const rating = (
  voterUid: string,
  values: CardRating['values'],
  kind: CardRating['kind'] = 'outfield',
  targetUid = 'target',
  stars?: { skillStars: number; weakFootStars: number },
): CardRating => ({
  id: `${voterUid}_${targetUid}`, groupId: 'brotherhood', voterUid, targetUid, kind, values, ...stars,
});
const outfield = (base: number) => ({ VEL: base, TIR: base, PAS: base, DRI: base, DIF: base, FIS: base });

describe('carta FIFA votata dai compagni', () => {
  it('movimento: sei parametri FIFA, media aritmetica arrotondata e overall media parametri finali', () => {
    const card = computePlayerCard({
      favoriteRoles: ['EST'], targetUid: 'target',
      ratings: [
        rating('a', { VEL: 40, TIR: 60, PAS: 70, DRI: 71, DIF: 50, FIS: 65 }),
        rating('b', { VEL: 80, TIR: 80, PAS: 71, DRI: 71, DIF: 60, FIS: 66 }),
        rating('c', { VEL: 99, TIR: 99, PAS: 71, DRI: 70, DIF: 70, FIS: 67 }),
      ],
    });
    expect(card.stats.map((s) => s.key)).toEqual(['VEL', 'TIR', 'PAS', 'DRI', 'DIF', 'FIS']);
    // Medie aritmetiche: 73, 79.67→80, 70.67→71, 70.67→71, 60, 66.
    expect(card.stats.map((s) => s.value)).toEqual([73, 80, 71, 71, 60, 66]);
    // Overall dai parametri finali già arrotondati: 421 / 6 = 70.17 → 70.
    expect(card.overall).toBe(70);
    expect(card.tier).toBe('argento');
    expect(card.voterCount).toBe(3);
    expect(card.provisional).toBe(false);
  });

  it('media aritmetica di tutti i voti, duplicati votante ignorati', () => {
    const aggregate = aggregateCardRatings('outfield', [
      rating('a', outfield(70)), rating('a', outfield(40)), rating('b', outfield(80)), rating('c', outfield(99)),
    ], 'target');
    expect(aggregate.voterCount).toBe(3);
    expect(aggregate.values.VEL).toBe(83); // (70 + 80 + 99) / 3 = 83
  });

  it('senza voti parametri provvisori base ruolo', () => {
    const card = computePlayerCard({ favoriteRoles: ['ATT'] });
    expect(card.provisional).toBe(true);
    expect(card.stats.find((s) => s.key === 'TIR')?.value).toBe(76);
    expect(card.stats.find((s) => s.key === 'DIF')?.value).toBe(50);
  });

  it('portiere fisso o POR principale: parametri portiere', () => {
    expect(cardRatingKindForPlayer({ favoriteRoles: ['ATT'], isFixedGoalkeeper: true })).toBe('goalkeeper');
    expect(cardRatingKindForPlayer({ favoriteRoles: ['POR', 'ATT'] })).toBe('goalkeeper');
    expect(cardRatingKindForPlayer({ favoriteRoles: ['ATT', 'POR'] })).toBe('outfield');
    const card = computePlayerCard({
      favoriteRoles: ['POR'], targetUid: 'gk',
      ratings: [rating('a', { TUF: 90, PRE: 80, RIN: 70, RIF: 95, VEL: 60, POS: 85 }, 'goalkeeper', 'gk')],
    });
    expect(card.stats.map((s) => s.key)).toEqual(['TUF', 'PRE', 'RIN', 'RIF', 'VEL', 'POS']);
    expect(card.overall).toBe(80);
  });

  it('voti tipo diverso e autovoti non entrano', () => {
    const card = computePlayerCard({
      favoriteRoles: ['POR'], targetUid: 'gk',
      ratings: [
        rating('a', outfield(99), 'outfield', 'gk'),
        rating('gk', { TUF: 99, PRE: 99, RIN: 99, RIF: 99, VEL: 99, POS: 99 }, 'goalkeeper', 'gk'),
      ],
    });
    expect(card.provisional).toBe(true);
    expect(card.voterCount).toBe(0);
  });

  it('validazione permessi logici e valori 40-99 interi esatti', () => {
    expect(canRateCard('a', 'b')).toBe(true);
    expect(canRateCard('a', 'a')).toBe(false);
    expect(canRateCard(null, 'b')).toBe(false);
    expect(validateCardRatingValues('outfield', outfield(65)).ok).toBe(true);
    expect(validateCardRatingValues('outfield', { ...outfield(65), VEL: 39 }).ok).toBe(false);
    expect(validateCardRatingValues('outfield', { ...outfield(65), VEL: 65.5 }).ok).toBe(false);
    expect(validateCardRatingValues('goalkeeper', outfield(65)).ok).toBe(false);
  });

  it('stelle Skill Moves/Weak Foot: media arrotondata alla mezza stella più vicina', () => {
    expect(roundToHalfStar(3.25)).toBe(3.5);
    expect(roundToHalfStar(3.24)).toBe(3);
    expect(roundToHalfStar(3.26)).toBe(3.5);
    expect(roundToHalfStar(0.24)).toBe(0);
    expect(roundToHalfStar(4.9)).toBe(5);
    const card = computePlayerCard({
      favoriteRoles: ['EST'], targetUid: 'target',
      ratings: [
        rating('a', outfield(70), 'outfield', 'target', { skillStars: 4, weakFootStars: 3 }),
        rating('b', outfield(70), 'outfield', 'target', { skillStars: 3, weakFootStars: 3 }),
        rating('c', outfield(70), 'outfield', 'target', { skillStars: 3, weakFootStars: 2 }),
        rating('d', outfield(70), 'outfield', 'target', { skillStars: 3, weakFootStars: 2 }),
      ],
    });
    // Skill media 3,25 → 3,5; Weak Foot media 2,5 → 2,5.
    expect(card.skillStars).toBe(3.5);
    expect(card.weakFootStars).toBe(2.5);
    expect(card.starVoterCount).toBe(4);
    expect(card.starsProvisional).toBe(false);
    expect(formatCardStars(card.skillStars)).toBe('3,5');
    expect(formatCardStars(null)).toBe('—');
  });

  it('legacy senza stelle: parametri contano, stelle in attesa e carta incompleta', () => {
    const legacy = rating('a', outfield(80));
    const card = computePlayerCard({ favoriteRoles: ['EST'], targetUid: 'target', ratings: [legacy] });
    expect(card.provisional).toBe(false);
    expect(card.overall).toBe(80);
    expect(card.skillStars).toBeNull();
    expect(card.weakFootStars).toBeNull();
    expect(card.starsProvisional).toBe(true);
    expect(isCompleteCardRating('outfield', legacy)).toBe(false);
    const complete = rating('a', outfield(80), 'outfield', 'target', { skillStars: 0, weakFootStars: 5 });
    expect(isCompleteCardRating('outfield', complete)).toBe(true);
    // 0 stelle è un voto valido, diverso da in attesa.
    const zeroCard = computePlayerCard({ favoriteRoles: ['EST'], targetUid: 'target', ratings: [complete] });
    expect(zeroCard.skillStars).toBe(0);
    expect(zeroCard.weakFootStars).toBe(5);
  });

  it('validazione stelle: solo intere 0-5, entrambe richieste', () => {
    expect(validateCardStars({ skillStars: 0, weakFootStars: 5 }).ok).toBe(true);
    expect(validateCardStars({ skillStars: 3.5, weakFootStars: 3 }).ok).toBe(false);
    expect(validateCardStars({ skillStars: 6, weakFootStars: 3 }).ok).toBe(false);
    expect(validateCardStars({ skillStars: -1, weakFootStars: 3 }).ok).toBe(false);
    expect(validateCardStars({ skillStars: 3 }).ok).toBe(false);
    expect(validateCardStars(undefined).ok).toBe(false);
  });

  it('regole Firestore: stelle in coppia intere 0-5, legacy senza stelle ammesse', () => {
    const section = firestoreRules.slice(
      firestoreRules.indexOf('match /cardRatings/{ratingId}'),
      firestoreRules.indexOf('// Classifica Simulatore separata'),
    );
    expect(section).toContain("'skillStars', 'weakFootStars'");
    expect(section).toContain('function validStars()');
    expect(section).toContain('value is int && value >= 0 && value <= 5');
    expect(section).toContain('&& validStars();');
    // Overall visibili anche ai non-admin: lettura membri attivi.
    expect(section).toContain('allow read: if isActive();');
    expect(section).not.toContain('allow read: if isAdmin();');
  });
});

describe('aggiornamento rapido valutazioni carta', () => {
  it('riconosce salvataggio invariato ed evita scritture ridondanti', () => {
    const existing = rating('a', outfield(70), 'outfield', 'target', { skillStars: 4, weakFootStars: 3 });
    expect(sameCardRatingInput(existing, 'outfield', outfield(70), { skillStars: 4, weakFootStars: 3 })).toBe(true);
    expect(sameCardRatingInput(existing, 'outfield', { ...outfield(70), VEL: 71 }, { skillStars: 4, weakFootStars: 3 })).toBe(false);
    expect(sameCardRatingInput(existing, 'outfield', outfield(70), { skillStars: 5, weakFootStars: 3 })).toBe(false);
    expect(sameCardRatingInput(undefined, 'outfield', outfield(70), { skillStars: 4, weakFootStars: 3 })).toBe(false);
  });

  it('upsert/remove ottimistici conservano identità delle altre valutazioni', () => {
    const first = rating('a', outfield(70));
    const second = rating('b', outfield(80));
    const updatedFirst = rating('a', outfield(90));
    const updated = upsertCardRating([first, second], updatedFirst);
    expect(updated[0]).toBe(updatedFirst);
    expect(updated[1]).toBe(second);
    expect(removeCardRating(updated, second.id)).toEqual([updatedFirst]);
    expect(removeCardRating(updated, 'missing')).toBe(updated);
  });

  it('raggruppa per target per aggregare ogni carta una sola volta', () => {
    const grouped = groupCardRatingsByTarget([
      rating('a', outfield(70), 'outfield', 'one'),
      rating('b', outfield(80), 'outfield', 'two'),
      rating('c', outfield(90), 'outfield', 'one'),
    ]);
    expect(grouped.get('one')?.map((item) => item.voterUid)).toEqual(['a', 'c']);
    expect(grouped.get('two')?.map((item) => item.voterUid)).toEqual(['b']);
  });
});
