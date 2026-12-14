import { INITIAL_CORE_FRIENDS } from '../../data/mockFriends';
import type { Repositories } from './ports';

/**
 * Implementazione mock delle porte: stessi dati e comportamenti del
 * prototipo Gemini, senza rete. Serve a sviluppare e provare la grafica
 * prima di collegare Firebase. Non contiene logica di dominio.
 */
export function createMockRepositories(): Repositories {
  return {
    auth: {
      async signIn() {
        return { uid: '1', isFirstLogin: true };
      },
      async signOut() {},
    },
    players: {
      async listGroupPlayers() {
        return INITIAL_CORE_FRIENDS;
      },
    },
    matches: {
      async getUpcomingMatch() {
        return {
          mode: '5v5',
          dateLabel: 'Giovedì 18 Dicembre',
          time: '21:00',
          location: 'Campetti Via Roma',
          createdBy: 'Domenico',
        };
      },
      async createMatch() {},
      async setRsvp() {},
      async setGuestCount() {},
    },
    votes: {
      async submitVotes() {},
    },
  };
}
