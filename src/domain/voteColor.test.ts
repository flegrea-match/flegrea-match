import { describe, expect, it } from 'vitest';
import {
  isVoteBelowSix,
  isVoteYellow,
  voteBadgeClass,
  voteCanvasColors,
  voteColorClass,
  voteTone,
} from './voteColor';

describe('scala colori voti', () => {
  it('sotto 6 è rosso, 6.0–6.5 giallo, sopra 6.5 verde', () => {
    expect(voteTone(4)).toBe('red');
    expect(voteTone(5.99)).toBe('red');
    expect(voteTone(6)).toBe('yellow');
    expect(voteTone(6.25)).toBe('yellow');
    expect(voteTone(6.5)).toBe('yellow');
    expect(voteTone(6.51)).toBe('green');
    expect(voteTone(7)).toBe('green');
    expect(voteTone(10)).toBe('green');
  });

  it('media 0 senza presenze e voto assente restano neutri', () => {
    expect(voteTone(0)).toBe('neutral');
    expect(voteTone(null)).toBe('neutral');
    expect(voteTone(undefined)).toBe('neutral');
    expect(voteTone(Number.NaN)).toBe('neutral');
    expect(isVoteBelowSix(0)).toBe(false);
    expect(isVoteBelowSix(null)).toBe(false);
  });

  it('helper di compatibilità coerenti con la scala', () => {
    expect(isVoteBelowSix(5.5)).toBe(true);
    expect(isVoteBelowSix(6)).toBe(false);
    expect(isVoteYellow(6)).toBe(true);
    expect(isVoteYellow(6.5)).toBe(true);
    expect(isVoteYellow(6.51)).toBe(false);
  });

  it('classi testo: rosso, giallo, verde e neutro personalizzabile', () => {
    expect(voteColorClass(5.5)).toBe('text-red-300');
    expect(voteColorClass(6)).toBe('text-yellow-300');
    expect(voteColorClass(6.5)).toBe('text-yellow-300');
    expect(voteColorClass(7)).toBe('text-emerald-300');
    expect(voteColorClass(7, 'text-white')).toBe('text-emerald-300');
    expect(voteColorClass(0)).toBe('text-slate-300');
    expect(voteColorClass(null, 'text-white')).toBe('text-white');
  });

  it('badge e canvas seguono la stessa scala', () => {
    expect(voteBadgeClass(5.5)).toContain('text-red-200');
    expect(voteBadgeClass(6)).toContain('text-yellow-200');
    expect(voteBadgeClass(6.5)).toContain('text-yellow-200');
    expect(voteBadgeClass(7)).toContain('text-emerald-200');
    expect(voteBadgeClass(0)).toContain('text-slate-300');
    expect(voteBadgeClass(null)).toContain('text-slate-300');

    expect(voteCanvasColors(5.5).text).toBe('#fecaca');
    expect(voteCanvasColors(6).text).toBe('#fde047');
    expect(voteCanvasColors(6.5).text).toBe('#fde047');
    expect(voteCanvasColors(7).text).toBe('#6ee7b7');
    expect(voteCanvasColors(0).text).toBe('#cbd5e1');
    expect(voteCanvasColors(null).text).toBe('#cbd5e1');
  });
});
