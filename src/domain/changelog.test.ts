import { describe, expect, it } from 'vitest';
import { CHANGELOG, LATEST_CHANGELOG_VERSION } from './changelog';

describe('changelog', () => {
  it('ha la Beta 1.0 come voce più recente con le novità principali', () => {
    expect(LATEST_CHANGELOG_VERSION).toBe('Beta 1.0');
    const titles = CHANGELOG[0].items.map((item) => item.title).join(' ');
    expect(titles).toContain('Carte giocatore');
    expect(titles).toContain('Squadre equilibrate');
    expect(titles).toContain('Premi divertenti e pagella ironica');
    expect(titles).toContain('Carta speciale MVP');
    const descriptions = CHANGELOG[0].items.map((item) => item.description).join(' ');
    expect(descriptions).toContain('scheda giocatore in Classifiche');
    expect(descriptions).toContain('Profilo resta compatto');
    expect(descriptions).not.toContain('Profilo → Valuta compagni');
  });

  it('ogni voce ha versione, titolo e contenuti leggibili', () => {
    for (const entry of CHANGELOG) {
      expect(entry.version.length).toBeGreaterThan(0);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.items.length).toBeGreaterThan(0);
      for (const item of entry.items) {
        expect(item.title.length).toBeGreaterThan(0);
        expect(item.description.length).toBeGreaterThan(20);
      }
    }
  });
});
