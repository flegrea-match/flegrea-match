import type { Player } from '../domain/types';

/**
 * Dati di esempio del prototipo Gemini.
 * Da sostituire con i dati reali letti da Firestore tramite i repository
 * in src/infrastructure: le schermate non devono conoscere questa fonte.
 */
export const INITIAL_CORE_FRIENDS: Player[] = [
  {
    id: '1',
    name: 'Domenico',
    nick: 'Dom',
    role: 'CEN',
    color: 'from-emerald-400 to-teal-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 2, matchVote: 7.6 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 1, matchVote: 7.2 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 1, matchVote: 7.8 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 3, matchVote: 8.0 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 0, matchVote: 6.8 },
    ]
  },
  {
    id: '2',
    name: 'Marco',
    nick: 'El Muro',
    role: 'DIF',
    color: 'from-sky-400 to-blue-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 0, matchVote: 7.8 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 1, matchVote: 7.5 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 0, matchVote: 8.1 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 0, matchVote: 7.4 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 1, matchVote: 7.6 },
    ]
  },
  {
    id: '3',
    name: 'Luca',
    nick: 'Gattuso',
    role: 'CEN',
    color: 'from-amber-400 to-orange-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 1, matchVote: 7.0 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 2, matchVote: 7.4 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 0, matchVote: 6.9 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 1, matchVote: 7.1 },
    ]
  },
  {
    id: '4',
    name: 'Andrea',
    nick: 'Saracinesca',
    role: 'POR',
    color: 'from-purple-400 to-indigo-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 0, matchVote: 8.0 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 0, matchVote: 7.7 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 0, matchVote: 8.3 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 0, matchVote: 7.5 },
    ]
  },
  {
    id: '5',
    name: 'Matteo',
    nick: 'Bomber',
    role: 'ATT',
    color: 'from-rose-400 to-red-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 3, matchVote: 8.2 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 2, matchVote: 7.3 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 2, matchVote: 7.9 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 4, matchVote: 8.5 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 1, matchVote: 6.7 },
    ]
  },
  {
    id: '6',
    name: 'Davide',
    nick: 'Freccia',
    role: 'ATT',
    color: 'from-cyan-400 to-blue-500',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 2, matchVote: 7.1 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 1, matchVote: 7.0 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 2, matchVote: 7.2 },
    ]
  },
  {
    id: '7',
    name: 'Simone',
    nick: 'Regista',
    role: 'CEN',
    color: 'from-lime-400 to-emerald-600',
    history: [
      { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 1, matchVote: 7.3 },
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 1, matchVote: 7.1 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 1, matchVote: 7.4 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 2, matchVote: 7.6 },
    ]
  },
  {
    id: '8',
    name: 'Giuseppe',
    nick: 'Roccia',
    role: 'DIF',
    color: 'from-indigo-400 to-blue-700',
    history: [
      { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 0, matchVote: 6.9 },
      { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 0, matchVote: 7.2 },
      { matchId: 'm4', isoDate: '2026-11-20', label: '20 Nov • 5v5', goals: 1, matchVote: 7.0 },
      { matchId: 'm5', isoDate: '2026-11-13', label: '13 Nov • 5v5', goals: 0, matchVote: 6.8 },
    ]
  },
];
