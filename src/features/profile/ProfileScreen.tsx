import {
  LogOut,
  Camera,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AvatarPicker } from '../../components/ui/AvatarPicker';
import { AVATAR_GRADIENTS } from '../../domain/constants';

export function ProfileScreen() {
  const {
    authUser,
    profile,
    avatarPreview,
    avatarPresetId,
    avatarGradient,
    handleAvatarUpload,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    openProfileEditor,
    handleSignOut,
    myStats,
  } = useBrotherhood();

  return (
            <div className="space-y-4">
              <div className="liquid-glass rounded-[32px] p-6 text-center">
                <label className="relative inline-block cursor-pointer group">
                  <div
                    className={`w-20 h-20 mx-auto rounded-full bg-gradient-to-br ${avatarGradient} flex items-center justify-center text-2xl font-extrabold text-white shadow-xl border-2 border-white/40 overflow-hidden`}
                  >
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt="Profilo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (profile?.name || 'B')[0].toUpperCase()
                    )}
                  </div>
                  <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full liquid-btn-emerald flex items-center justify-center shadow">
                    <Camera className="w-3.5 h-3.5 text-white" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>

                <h3 className="text-lg font-bold text-white mt-3">
                  #{profile?.jerseyNumber ?? '—'} {profile?.name || 'Membro Brotherhood'}
                </h3>
                <p className="text-xs text-emerald-300 font-medium">
                  Ruoli preferiti: {profile?.favoriteRoles.join(' • ') || 'Da impostare'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">{authUser?.email}</p>

                <div className="grid grid-cols-3 gap-2 mt-5 p-3 rounded-2xl bg-black/30 border border-white/10">
                  <div>
                    <span className="text-base font-extrabold text-white block">
                      {myStats.presenze}
                    </span>
                    <span className="text-[10px] text-slate-400">Presenze</span>
                  </div>
                  <div>
                    <span className="text-base font-extrabold text-emerald-300 block">
                      {myStats.gol}
                    </span>
                    <span className="text-[10px] text-slate-400">Gol</span>
                  </div>
                  <div>
                    <span className="text-base font-extrabold text-amber-300 block">
                      {myStats.mediaVoto.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-slate-400">Media Voto</span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 mt-4">
                  {AVATAR_GRADIENTS.map((gradient) => (
                    <button
                      key={gradient}
                      type="button"
                      aria-label="Scegli colore avatar"
                      onClick={() => handleSelectAvatarGradient(gradient)}
                      className={`w-5 h-5 rounded-full bg-gradient-to-br ${gradient} border ${!avatarPreview && avatarGradient === gradient ? 'border-white scale-125' : 'border-white/20 opacity-70'} transition-all`}
                    />
                  ))}
                </div>

                <div className="mt-5 text-left">
                  <AvatarPicker
                    selectedPresetId={avatarPresetId}
                    onSelect={handleSelectAvatarPreset}
                  />
                </div>

                <button
                  onClick={openProfileEditor}
                  className="mt-4 w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold transition-colors"
                >
                  Modifica Nome, Numero o Ruoli
                </button>

                <button
                  onClick={() => void handleSignOut()}
                  className="mt-2.5 w-full py-3 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/30 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Disconnetti e torna al Login</span>
                </button>
              </div>
            </div>
  );
}
