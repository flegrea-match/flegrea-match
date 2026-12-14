/**
 * Avatar illustrati preinstallati con l'app.
 *
 * Le immagini stanno in `public/avatars`: vengono pubblicate insieme al
 * sito e precaricate dalla PWA. In Firestore basterà salvare `src`
 * (o l'id) nel profilo, senza Firebase Storage.
 */
export interface AvatarPreset {
  id: string;
  label: string;
  src: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'messi', label: 'Messi', src: '/avatars/messi.webp' },
  { id: 'cristiano-ronaldo', label: 'CR7', src: '/avatars/cristiano-ronaldo.webp' },
  { id: 'neymar', label: 'Neymar', src: '/avatars/neymar.webp' },
  { id: 'mbappe', label: 'Mbappé', src: '/avatars/mbappe.webp' },
  { id: 'joao-felix', label: 'João Félix', src: '/avatars/joao-felix.webp' },
] as const;
