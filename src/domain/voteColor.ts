/**
 * Segnalazione visiva dei voti.
 *
 * Regola Domenico:
 * - sotto 6.0: rosso;
 * - da 6.0 a 6.5 inclusi: giallo;
 * - sopra 6.5: verde.
 *
 * La media 0.00 di chi non ha presenze (o un voto assente) resta neutra:
 * non è un'insufficienza.
 */
export const VOTE_PASS_THRESHOLD = 6;
export const VOTE_YELLOW_MAX = 6.5;

export type VoteTone = 'neutral' | 'red' | 'yellow' | 'green';

export function voteTone(vote: number | null | undefined): VoteTone {
  if (typeof vote !== 'number' || !Number.isFinite(vote) || vote === 0) {
    return 'neutral';
  }
  if (vote < VOTE_PASS_THRESHOLD) return 'red';
  if (vote <= VOTE_YELLOW_MAX) return 'yellow';
  return 'green';
}

export function isVoteBelowSix(vote: number | null | undefined): boolean {
  return voteTone(vote) === 'red';
}

export function isVoteYellow(vote: number | null | undefined): boolean {
  return voteTone(vote) === 'yellow';
}

/**
 * Classe testo Tailwind secondo la scala voti.
 * `neutralClass` è usato solo per voto assente/media 0 senza presenze,
 * così le UI possono mantenere il proprio colore neutro (bianco, slate…).
 */
export function voteColorClass(
  vote: number | null | undefined,
  neutralClass = 'text-slate-300',
): string {
  switch (voteTone(vote)) {
    case 'red':
      return 'text-red-300';
    case 'yellow':
      return 'text-yellow-300';
    case 'green':
      return 'text-emerald-300';
    default:
      return neutralClass;
  }
}

/** Badge Liquid Glass per un voto, con la stessa scala rosso/giallo/verde. */
export function voteBadgeClass(vote: number | null | undefined): string {
  switch (voteTone(vote)) {
    case 'red':
      return 'border-red-300/50 bg-red-500/20 text-red-200';
    case 'yellow':
      return 'border-yellow-300/50 bg-yellow-400/20 text-yellow-200';
    case 'green':
      return 'border-emerald-300/50 bg-emerald-400/20 text-emerald-200';
    default:
      return 'border-white/15 bg-white/[0.06] text-slate-300';
  }
}

/** Colori Canvas per l'immagine pagelle WhatsApp. */
export function voteCanvasColors(vote: number | null | undefined): {
  background: string;
  border: string;
  text: string;
} {
  switch (voteTone(vote)) {
    case 'red':
      return {
        background: 'rgba(239,68,68,0.22)',
        border: 'rgba(252,165,165,0.62)',
        text: '#fecaca',
      };
    case 'yellow':
      return {
        background: 'rgba(234,179,8,0.22)',
        border: 'rgba(253,224,71,0.58)',
        text: '#fde047',
      };
    case 'green':
      return {
        background: 'rgba(16,185,129,0.22)',
        border: 'rgba(110,231,183,0.58)',
        text: '#6ee7b7',
      };
    default:
      return {
        background: 'rgba(148,163,184,0.16)',
        border: 'rgba(203,213,225,0.38)',
        text: '#cbd5e1',
      };
  }
}
