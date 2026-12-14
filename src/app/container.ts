import { createMockRepositories } from '../infrastructure/repositories/mockRepositories';
import type { Repositories } from '../infrastructure/repositories/ports';

/**
 * Composition root: unico punto che decide quali implementazioni usare.
 *
 * Oggi: repository mock (dati del prototipo, nessuna rete).
 * Domani: qui si sceglierà l'adapter Firestore quando
 * isFirebaseConfigured sarà vero, senza modificare schermate o stato.
 */
export const repositories: Repositories = createMockRepositories();

/** Gruppo attivo dell'app. In futuro potrà arrivare dal profilo utente. */
export const ACTIVE_GROUP_ID = 'brotherhood';
