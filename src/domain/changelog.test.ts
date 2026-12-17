import { describe, expect, it } from 'vitest';
import { CHANGELOG, LATEST_CHANGELOG_VERSION } from './changelog';

describe('changelog', () => {
  it('ha la Beta 1.1 come voce più recente e la Beta 1.0 subito sotto', () => {
    expect(LATEST_CHANGELOG_VERSION).toBe('Beta 1.1');
    expect(CHANGELOG[1].version).toBe('Beta 1.0');
    const latestTitles = CHANGELOG[0].items.map((item) => item.title).join(' ');
    expect(latestTitles).toContain('Simulatore draft');
    expect(latestTitles).toContain('Schermata intera');
    expect(latestTitles).toContain('Presenti e formazione già alla creazione');
    const latestDescriptions = CHANGELOG[0].items.map((item) => item.description).join(' ');
    expect(latestDescriptions).toContain('10-14 eventi');
    expect(latestDescriptions).toContain('avatar del protagonista e icona');
    expect(latestDescriptions).toContain('Campo di gioco e Quota a persona');
    const titles = CHANGELOG[1].items.map((item) => item.title).join(' ');
    expect(titles).toContain('Carte giocatore');
    expect(titles).toContain('Squadre equilibrate');
    expect(titles).toContain('Premi divertenti e pagella ironica');
    expect(titles).toContain('Carta speciale MVP');
    const descriptions = CHANGELOG[1].items.map((item) => item.description).join(' ');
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
