import { createFirebaseRepositories } from '../infrastructure/repositories/firebaseRepositories';
import type { Repositories } from '../infrastructure/repositories/ports';

/** Composition root: l'app usa i repository reali Firebase. */
export const repositories: Repositories = createFirebaseRepositories();

export const ACTIVE_GROUP_ID = 'brotherhood';
