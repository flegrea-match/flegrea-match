interface PlayerAvatarProps {
  name: string;
  /** Classi Tailwind del gradiente usato se non c'è un'immagine. */
  color: string;
  avatarUrl?: string | null;
  className?: string;
}

/** Avatar circolare: immagine scelta se presente, altrimenti iniziale su gradiente. */
export function PlayerAvatar({ name, color, avatarUrl, className = '' }: PlayerAvatarProps) {
  return (
    <div
      className={`rounded-full bg-gradient-to-br ${color} flex items-center justify-center font-bold text-white overflow-hidden shrink-0 ${className}`}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={`Avatar di ${name}`} className="w-full h-full object-cover" />
      ) : (
        name[0]?.toUpperCase()
      )}
    </div>
  );
}
