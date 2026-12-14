import { createPushRepository } from '../infrastructure/push/pushRepository';
import { createFirebaseRepositories } from '../infrastructure/repositories/firebaseRepositories';
import type { Repositories } from '../infrastructure/repositories/ports';

/** Composition root: Firebase per dati/auth, Web Push per le notifiche. */
export const repositories: Repositories = {
  ...createFirebaseRepositories(),
  push: createPushRepository(),
};

export const ACTIVE_GROUP_ID = 'brotherhood';
