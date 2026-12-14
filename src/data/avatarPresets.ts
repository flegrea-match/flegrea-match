/**
 * Compatibilità: definizioni e regola di unicità vivono nel dominio
 * (`src/domain/avatars.ts`), così infrastructure e UI usano la stessa
 * fonte senza import circolari. Le immagini stanno in `public/avatars`
 * e vengono precaricate dalla PWA; in Firestore si salva `src`.
 */
export { AVATAR_PRESETS, type AvatarPreset } from '../domain/avatars';
