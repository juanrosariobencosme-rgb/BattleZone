import React, { useState } from 'react';
import { Check, Coins, Crosshair, Play, ShieldCheck, Sparkles, X } from 'lucide-react';
import { GRENADE_LIST, MELEE_LIST, PISTOL_WEAPONS, PRIMARY_WEAPONS, SKIN_LIST, WEAPONS } from '../shared/weapons';
import type { MeleeStyle, PlayerProfile, ReticleStyle, SkinId, WeaponId } from '../shared/types';
import { AdManager } from '../game/AdManager';
import { AudioEngine } from '../game/AudioEngine';

interface ShopModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onClose: () => void;
}

type ShopCategory = WeaponId | 'grenade';

const RETICLE_STYLES: { id: ReticleStyle; label: string }[] = [
  { id: 'cross', label: 'Cruz Táctica' },
  { id: 'dot', label: 'Punto Preciso' },
  { id: 'circle', label: 'Anillo Holo' },
  { id: 'tactical', label: 'Telémetro' },
];

const RETICLE_COLORS = ['#22d3ee', '#f59e0b', '#ef4444', '#22c55e', '#f8fafc'];

const WeaponSilhouette: React.FC<{ category: ShopCategory; primary: string; accent: string }> = ({
  category,
  primary,
  accent,
}) => {
  if (category === 'knife') {
    return (
      <svg viewBox="0 0 160 70" className="w-36 h-14 drop-shadow-md">
        <path
          d="M95 14 Q138 22 142 46 Q116 34 90 36 Z"
          fill={primary}
          stroke={accent}
          strokeWidth="2"
        />
        <rect x="46" y="28" width="46" height="12" rx="5" fill="#0f172a" stroke={accent} strokeWidth="1.5" />
        <circle cx="34" cy="34" r="10" fill="none" stroke={accent} strokeWidth="4" />
      </svg>
    );
  }
  if (category === 'pistol') {
    return (
      <svg viewBox="0 0 150 70" className="w-32 h-14 drop-shadow-md">
        <rect x="40" y="14" width="76" height="16" rx="3" fill={primary} stroke={accent} strokeWidth="1.5" />
        <rect x="46" y="30" width="60" height="8" rx="2" fill="#0f172a" />
        <polygon points="48,38 66,38 58,62 40,62" fill="#1e293b" stroke={accent} strokeWidth="1" />
        <rect x="112" y="11" width="6" height="4" fill={accent} />
      </svg>
    );
  }
  if (category === 'heavy_pistol') {
    return (
      <svg viewBox="0 0 165 70" className="w-36 h-14 drop-shadow-md">
        <rect x="42" y="13" width="88" height="17" rx="3" fill={primary} stroke={accent} strokeWidth="1.5" />
        <rect x="48" y="30" width="76" height="9" rx="2" fill="#0f172a" />
        <rect x="92" y="39" width="24" height="6" rx="1" fill={accent} />
        <polygon points="50,38 70,38 62,62 42,62" fill="#1e293b" stroke={accent} strokeWidth="1" />
      </svg>
    );
  }
  if (category === 'revolver') {
    return (
      <svg viewBox="0 0 170 70" className="w-36 h-14 drop-shadow-md">
        <rect x="86" y="16" width="64" height="11" rx="2" fill={primary} stroke={accent} strokeWidth="1.5" />
        <rect x="52" y="18" width="34" height="18" rx="4" fill="#475569" stroke={accent} strokeWidth="1.5" />
        <path d="M52 34 Q36 42 30 62 L48 62 Q54 46 62 36 Z" fill="#78350f" />
        <rect x="142" y="12" width="6" height="5" fill={accent} />
      </svg>
    );
  }
  if (category === 'grenade') {
    return (
      <svg viewBox="0 0 120 70" className="w-24 h-14 drop-shadow-md">
        <rect x="52" y="8" width="16" height="10" rx="2" fill={accent} />
        <path d="M58 8 L76 14 L78 24" stroke="#cbd5e1" strokeWidth="3" fill="none" />
        <ellipse cx="60" cy="42" rx="18" ry="22" fill={primary} stroke={accent} strokeWidth="2" />
        <line x1="44" y1="36" x2="76" y2="36" stroke="#0f172a" strokeWidth="2" />
        <line x1="44" y1="48" x2="76" y2="48" stroke="#0f172a" strokeWidth="2" />
      </svg>
    );
  }
  if (category === 'sniper' || category === 'arctic_sniper') {
    const isArctic = category === 'arctic_sniper';
    return (
      <svg viewBox="0 0 220 70" className="w-44 h-14 drop-shadow-md">
        <rect x="75" y="16" width="52" height="10" rx="2" fill="#0f172a" stroke={accent} strokeWidth="1.5" />
        <rect x="20" y="30" width="110" height="14" rx="2" fill={isArctic ? '#e2e8f0' : primary} />
        <rect x="130" y="33" width="64" height="6" fill="#64748b" />
        <rect x="184" y="30" width="28" height="12" rx="2" fill="#0f172a" stroke={accent} strokeWidth="1" />
        <polygon points="20,30 4,34 4,48 24,44" fill={isArctic ? '#e2e8f0' : primary} />
        <rect x="86" y="44" width="20" height="14" fill="#1e293b" />
        <polygon points="62,44 54,60 66,60 72,44" fill="#0f172a" />
      </svg>
    );
  }
  if (category === 'lmg') {
    return (
      <svg viewBox="0 0 215 70" className="w-44 h-14 drop-shadow-md">
        <rect x="72" y="16" width="26" height="8" rx="1" fill={accent} />
        <rect x="44" y="25" width="96" height="17" rx="2" fill={primary} stroke={accent} strokeWidth="1" />
        <rect x="140" y="28" width="62" height="7" fill="#64748b" />
        <rect x="82" y="42" width="28" height="20" rx="3" fill="#1e293b" stroke={accent} strokeWidth="1.5" />
        <polygon points="44,27 14,31 14,47 44,41" fill={primary} />
        <polygon points="56,42 48,60 60,60 66,42" fill="#0f172a" />
      </svg>
    );
  }
  if (category === 'burst_rifle') {
    return (
      <svg viewBox="0 0 205 70" className="w-40 h-14 drop-shadow-md">
        <rect x="76" y="13" width="32" height="10" rx="2" fill="#0f172a" stroke={accent} strokeWidth="1.5" />
        <rect x="42" y="26" width="94" height="14" rx="2" fill={primary} />
        <rect x="136" y="29" width="54" height="6" fill="#64748b" />
        <polygon points="42,27 12,30 12,48 42,40" fill={primary} />
        <rect x="88" y="40" width="16" height="18" fill="#1e293b" />
        <polygon points="56,40 48,58 60,58 66,40" fill="#0f172a" />
      </svg>
    );
  }
  if (category === 'shotgun' || category === 'auto_shotgun') {
    return (
      <svg viewBox="0 0 200 70" className="w-40 h-14 drop-shadow-md">
        <rect x="45" y="26" width="85" height="15" rx="2" fill={primary} />
        <rect x="128" y="27" width="62" height="6" fill="#64748b" />
        <rect x="128" y="35" width="48" height="6" fill={accent} />
        {category === 'auto_shotgun' ? (
          <circle cx="96" cy="49" r="11" fill="#1e293b" stroke={accent} strokeWidth="2" />
        ) : (
          <rect x="132" y="35" width="28" height="9" rx="2" fill="#0f172a" />
        )}
        <polygon points="45,28 12,34 10,50 48,41" fill={primary} />
      </svg>
    );
  }
  if (category === 'smg') {
    return (
      <svg viewBox="0 0 180 70" className="w-36 h-14 drop-shadow-md">
        <rect x="64" y="16" width="22" height="8" rx="1" fill={accent} />
        <rect x="42" y="26" width="76" height="16" rx="2" fill={primary} />
        <rect x="118" y="29" width="44" height="9" rx="2" fill="#0f172a" />
        <polygon points="84,42 94,42 100,64 88,64" fill="#1e293b" />
        <polygon points="54,42 46,58 58,58 64,42" fill="#0f172a" />
        <rect x="20" y="28" width="22" height="10" fill="#334155" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 70" className="w-40 h-14 drop-shadow-md">
      <rect x="74" y="16" width="24" height="8" rx="1" fill={accent} />
      <rect x="44" y="26" width="88" height="14" rx="2" fill={primary} />
      <rect x="132" y="29" width="54" height="6" fill="#64748b" />
      <rect x="180" y="27" width="10" height="10" fill={accent} />
      <polygon points="44,28 14,30 14,46 44,40" fill={primary} />
      <polygon points="88,40 98,40 104,62 92,62" fill="#1e293b" />
      <polygon points="62,40 54,58 65,58 72,40" fill="#0f172a" />
    </svg>
  );
};

export const ShopModal: React.FC<ShopModalProps> = ({ profile, onUpdateProfile, onClose }) => {
  const [tab, setTab] = useState<'skins' | 'reticle' | 'upgrades'>('skins');
  const [category, setCategory] = useState<ShopCategory>(profile.selectedPrimary);
  const [adPlaying, setAdPlaying] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(0);
  const [rewardMessage, setRewardMessage] = useState('');

  const unlockedForCat = profile.unlockedSkins[category] || ['default'];
  const equippedForCat = profile.equippedSkins[category] || 'default';

  const handleBuyOrEquip = (skinId: SkinId, price: number) => {
    AudioEngine.playUiClick();
    const isUnlocked = unlockedForCat.includes(skinId);
    if (isUnlocked) {
      onUpdateProfile({
        ...profile,
        equippedSkins: { ...profile.equippedSkins, [category]: skinId },
      });
      return;
    }
    if (profile.coins < price) return;
    onUpdateProfile({
      ...profile,
      coins: profile.coins - price,
      unlockedSkins: {
        ...profile.unlockedSkins,
        [category]: [...unlockedForCat, skinId],
      },
      equippedSkins: {
        ...profile.equippedSkins,
        [category]: skinId,
      },
    });
  };

  const firearmCategories = [...PRIMARY_WEAPONS, ...PISTOL_WEAPONS];
  const upgradeCosts = [320, 420, 620];
  const selectedWeaponId =
    category === 'knife' || category === 'grenade' ? profile.selectedPrimary : category;
  const upgradeLevel =
    category === 'knife' || category === 'grenade'
      ? 0
      : Math.max(0, Math.min(3, Math.floor(profile.damageUpgrades?.[category] ?? 0)));
  const nextUpgradeCost = upgradeCosts[upgradeLevel];

  const purchaseDamageUpgrade = (weaponId: WeaponId) => {
    const level = Math.max(0, Math.min(3, Math.floor(profile.damageUpgrades?.[weaponId] ?? 0)));
    const cost = upgradeCosts[level];
    if (level >= 3 || profile.coins < cost) return;
    AudioEngine.playUiClick();
    onUpdateProfile({
      ...profile,
      coins: profile.coins - cost,
      damageUpgrades: { ...profile.damageUpgrades, [weaponId]: level + 1 },
    });
  };

  const handleWatchRewardedAd = async () => {
    if (adPlaying) return;
    AudioEngine.playUiClick();
    setAdPlaying(true);
    setRewardMessage('');
    const ok = await AdManager.runRewardedAd((sec) => setAdSecondsLeft(sec));
    setAdPlaying(false);
    if (ok) {
      const reward = AdManager.getConfig().rewardCoins;
      onUpdateProfile({
        ...profile,
        coins: profile.coins + reward,
      });
      setRewardMessage(`+${reward} Strike Coins añadidos.`);
    }
  };

  const categoryButtons: { id: ShopCategory; label: string; slotTag: string }[] = [
    ...PRIMARY_WEAPONS.map((w) => ({ id: w.id as ShopCategory, label: w.shortName, slotTag: 'Principal' })),
    ...PISTOL_WEAPONS.map((w) => ({ id: w.id as ShopCategory, label: w.shortName, slotTag: 'Pistola' })),
    { id: 'knife', label: `Armas Blancas (${MELEE_LIST.length})`, slotTag: 'Cuerpo a Cuerpo' },
    { id: 'grenade', label: `Granadas (${GRENADE_LIST.length})`, slotTag: 'Utilidad' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4">
      <div className="w-full max-w-5xl rounded-2xl border-2 border-cyan-400/40 bg-[#080d1a] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#050811]">
          <div className="flex items-center gap-4">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-wider text-white uppercase">
                Armería Rivals & Mirillas
              </h2>
              <span className="text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                Cosméticos 3D · Mejoras con Strike Coins
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-mono-num text-sm font-bold text-amber-300">{profile.coins}</span>
              <span className="text-xs text-amber-200/80">Strike Coins</span>
            </div>
            <button
              onClick={() => {
                AudioEngine.playUiClick();
                onClose();
              }}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Cerrar tienda"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-slate-800 bg-slate-900/70 flex-wrap gap-3">
          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => {
                AudioEngine.playUiClick();
                setTab('skins');
              }}
              className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors whitespace-nowrap ${
                tab === 'skins' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Skins 3D
            </button>
            <button
              onClick={() => {
                AudioEngine.playUiClick();
                setTab('reticle');
              }}
              className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'reticle' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              Mirilla Táctica
            </button>
            <button
              onClick={() => {
                AudioEngine.playUiClick();
                if (category === 'knife' || category === 'grenade') setCategory(profile.selectedPrimary);
                setTab('upgrades');
              }}
              className={`px-4 py-1.5 text-sm font-bold rounded-md transition-colors whitespace-nowrap ${
                tab === 'upgrades' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Mejoras de daño
            </button>
          </div>

          <div className="flex items-center gap-3">
            {rewardMessage && <span className="text-xs text-emerald-400 font-semibold">{rewardMessage}</span>}
            <button
              onClick={handleWatchRewardedAd}
              disabled={adPlaying}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition-all whitespace-nowrap shadow-md"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {adPlaying
                ? `Anuncio en curso (${adSecondsLeft}s)...`
                : `Ver anuncio corto (+${AdManager.getConfig().rewardCoins} Coins)`}
            </button>
          </div>
        </div>

        {adPlaying && (
          <div
            id="webstrike-rewarded-ad-slot"
            className="mx-6 mt-4 p-4 rounded-xl border border-amber-500/40 bg-slate-950 flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-semibold text-amber-300">Anuncio Recompensado (AdManager)</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Contenedor listo para AdSense / Poki / CrazyGames. Recibirás +100 Strike Coins al completar.
              </p>
            </div>
            <span className="font-mono-num text-xl font-bold text-white">{adSecondsLeft}s</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'skins' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                {categoryButtons.map((btn) => (
                  <button
                    key={btn.id}
                    onClick={() => {
                      AudioEngine.playUiClick();
                      setCategory(btn.id);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-all flex items-center gap-2 whitespace-nowrap ${
                      category === btn.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow'
                        : 'bg-slate-950/75 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span className="text-[10px] text-cyan-300/80 uppercase">{btn.slotTag}</span>
                  </button>
                ))}
              </div>

              {category === 'knife' && (
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-emerald-500/35 space-y-2">
                  <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                    Modelo de Arma Blanca Equipada
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {MELEE_LIST.map((m) => {
                      const active = (profile.appearance.meleeStyle ?? 'tactical') === m.id;
                      return (
                        <button
                          key={m.id}
                          onClick={() => {
                            AudioEngine.playUiClick();
                            onUpdateProfile({
                              ...profile,
                              appearance: { ...profile.appearance, meleeStyle: m.id as MeleeStyle },
                            });
                          }}
                          className={`p-2 rounded-lg border text-left text-xs font-bold transition-all ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                            <span className="truncate">{m.shortName}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-normal truncate mt-0.5">{m.category}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SKIN_LIST.map((skin) => {
                  const unlocked = unlockedForCat.includes(skin.id);
                  const equipped = equippedForCat === skin.id;
                  const canAfford = profile.coins >= skin.price;

                  return (
                    <div
                      key={skin.id}
                      className={`rounded-xl border-2 p-4 flex flex-col justify-between gap-4 transition-all ${
                        equipped
                          ? 'border-cyan-400 bg-slate-900 shadow-lg'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div
                          className="h-24 rounded-lg border border-white/10 mb-3 relative overflow-hidden flex items-center justify-center"
                          style={{
                            background: `radial-gradient(circle at 30% 25%, ${skin.accentColor}33, ${skin.secondaryColor} 75%)`,
                          }}
                        >
                          <WeaponSilhouette
                            category={category}
                            primary={skin.primaryColor}
                            accent={skin.accentColor}
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-bold text-white">{skin.name}</h3>
                          <span className="text-[11px] font-mono-num text-slate-400 uppercase">{skin.pattern}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          Acabado cosmético 3D · Sin ventaja de daño
                        </p>
                      </div>

                      <button
                        onClick={() => handleBuyOrEquip(skin.id, skin.price)}
                        disabled={!unlocked && !canAfford}
                        className={`w-full py-2.5 px-3 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
                          equipped
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                            : unlocked
                              ? 'bg-slate-800 hover:bg-slate-700 text-white'
                              : canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800/60 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-4 h-4" /> Equipada
                          </>
                        ) : unlocked ? (
                          'Equipar Skin'
                        ) : (
                          <>
                            <Coins className="w-3.5 h-3.5" /> Desbloquear · {skin.price}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : tab === 'reticle' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">Diseño de Mirilla</label>
                  <div className="grid grid-cols-2 gap-2">
                    {RETICLE_STYLES.map((st) => (
                      <button
                        key={st.id}
                        onClick={() => {
                          AudioEngine.playUiClick();
                          onUpdateProfile({
                            ...profile,
                            reticle: { ...profile.reticle, style: st.id },
                          });
                        }}
                        className={`px-3 py-2.5 rounded-lg text-xs font-semibold border text-left transition-colors ${
                          profile.reticle.style === st.id
                            ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">Color de Retícula</label>
                  <div className="flex items-center gap-3">
                    {RETICLE_COLORS.map((col) => (
                      <button
                        key={col}
                        onClick={() => {
                          AudioEngine.playUiClick();
                          onUpdateProfile({
                            ...profile,
                            reticle: { ...profile.reticle, color: col },
                          });
                        }}
                        className={`w-8 h-8 rounded-full border-2 transition-transform ${
                          profile.reticle.color === col ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: col }}
                        aria-label={`Color ${col}`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Tamaño ({profile.reticle.size}px)
                  </label>
                  <input
                    type="range"
                    min={6}
                    max={20}
                    value={profile.reticle.size}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        reticle: { ...profile.reticle, size: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>

              <div className="h-64 rounded-xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden">
                <div className="relative w-24 h-24 flex items-center justify-center">
                  {profile.reticle.style === 'dot' && (
                    <div
                      className="rounded-full"
                      style={{
                        width: Math.max(4, profile.reticle.size * 0.5),
                        height: Math.max(4, profile.reticle.size * 0.5),
                        backgroundColor: profile.reticle.color,
                      }}
                    />
                  )}
                  {profile.reticle.style === 'circle' && (
                    <div
                      className="rounded-full border-2"
                      style={{
                        width: profile.reticle.size * 2,
                        height: profile.reticle.size * 2,
                        borderColor: profile.reticle.color,
                      }}
                    />
                  )}
                  {(profile.reticle.style === 'cross' || profile.reticle.style === 'tactical') && (
                    <>
                      <div
                        className="absolute"
                        style={{
                          width: 2,
                          height: profile.reticle.size,
                          backgroundColor: profile.reticle.color,
                          transform: `translateY(-${profile.reticle.size * 0.8}px)`,
                        }}
                      />
                      <div
                        className="absolute"
                        style={{
                          width: 2,
                          height: profile.reticle.size,
                          backgroundColor: profile.reticle.color,
                          transform: `translateY(${profile.reticle.size * 0.8}px)`,
                        }}
                      />
                      <div
                        className="absolute"
                        style={{
                          width: profile.reticle.size,
                          height: 2,
                          backgroundColor: profile.reticle.color,
                          transform: `translateX(-${profile.reticle.size * 0.8}px)`,
                        }}
                      />
                      <div
                        className="absolute"
                        style={{
                          width: profile.reticle.size,
                          height: 2,
                          backgroundColor: profile.reticle.color,
                          transform: `translateX(${profile.reticle.size * 0.8}px)`,
                        }}
                      />
                      {profile.reticle.style === 'tactical' && (
                        <div
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: profile.reticle.color }}
                        />
                      )}
                    </>
                  )}
                </div>
                <span className="text-xs text-slate-400 mt-3">Vista previa en combate</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Potencia de armas</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Cada nivel añade +5 de daño. Costos: 320, 420 y 620 Strike Coins.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {firearmCategories.map((weapon) => (
                  <button
                    key={weapon.id}
                    type="button"
                    onClick={() => setCategory(weapon.id as WeaponId)}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                      category === weapon.id
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {weapon.shortName}
                  </button>
                ))}
              </div>
              <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/75 p-6 text-center">
                <WeaponSilhouette category={selectedWeaponId} primary="#64748b" accent="#fbbf24" />
                <div>
                  <h4 className="font-display text-xl font-bold text-white">{WEAPONS[selectedWeaponId].name}</h4>
                  <p className="mt-1 text-sm text-slate-300">
                    Nivel {upgradeLevel}/3 · +{upgradeLevel * 5} daño
                  </p>
                </div>
                <div className="grid w-full grid-cols-3 gap-2">
                  {upgradeCosts.map((cost, index) => {
                    const tierLevel = index + 1;
                    const owned = upgradeLevel >= tierLevel;
                    return (
                      <div
                        key={cost}
                        className={`rounded-lg border px-2 py-2 text-[11px] ${
                          owned
                            ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        <div className="font-bold">Nivel {tierLevel}</div>
                        <div>+{tierLevel * 5} daño</div>
                        <div className="mt-1 font-mono-num">{cost} coins</div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => purchaseDamageUpgrade(selectedWeaponId)}
                  disabled={upgradeLevel >= 3 || profile.coins < nextUpgradeCost}
                  className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {upgradeLevel >= 3 ? 'Mejora máxima' : `Comprar siguiente nivel · ${nextUpgradeCost} coins`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
