import type { PlayerProfile, SkinId, WeaponId } from '../shared/types';

const STORAGE_KEY = 'web_strike_profile_v2';

const DEFAULT_PROFILE: PlayerProfile = {
  nickname: '',
  coins: 200,
  kills: 0,
  deaths: 0,
  wins: 0,
  matchesPlayed: 0,
  mapasJugados: 0,
  unlockedSkins: {
    ar: ['default'],
    burst_rifle: ['default'],
    smg: ['default'],
    lmg: ['default'],
    shotgun: ['default'],
    auto_shotgun: ['default'],
    sniper: ['default'],
    arctic_sniper: ['default'],
    nova_rifle: ['default'],
    phase_carbine: ['default'],
    scorch_lmg: ['default'],
    vector_9: ['default'],
    eclipse_x: ['default'],
    pistol: ['default'],
    revolver: ['default'],
    heavy_pistol: ['default'],
    pulse_pistol: ['default'],
    rail_pistol: ['default'],
    shock_pistol: ['default'],
    nova_revolver: ['default'],
    meteor_pistol: ['default'],
    knife: ['default'],
    grenade: ['default'],
  },
  equippedSkins: {
    ar: 'default',
    burst_rifle: 'default',
    smg: 'default',
    lmg: 'default',
    shotgun: 'default',
    auto_shotgun: 'default',
    sniper: 'default',
    arctic_sniper: 'default',
    nova_rifle: 'default',
    phase_carbine: 'default',
    scorch_lmg: 'default',
    vector_9: 'default',
    eclipse_x: 'default',
    pistol: 'default',
    revolver: 'default',
    heavy_pistol: 'default',
    pulse_pistol: 'default',
    rail_pistol: 'default',
    shock_pistol: 'default',
    nova_revolver: 'default',
    meteor_pistol: 'default',
    knife: 'default',
    grenade: 'default',
  } as Record<WeaponId | 'grenade', SkinId>,
  reticle: {
    style: 'cross',
    color: '#22d3ee',
    size: 10,
  },
  selectedPrimary: 'ar',
  selectedPistol: 'pistol',
  selectedGrenade: 'frag',
  appearance: {
    outfit: 'swat',
    helmet: 'tactical',
    visor: 'none',
    armor: 'specops',
    backpack: 'assault',
    meleeStyle: 'tactical',
    armorColor: '#4b5542',
    glowColor: '#22d3ee',
  },
  voiceMode: 'ptt',
  sensitivity: 1.0,
  masterMuted: false,
  damageUpgrades: {},
  unlockedExclusiveWeapons: [],
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('web_strike_profile_v1');
    if (!raw) return structuredClone(DEFAULT_PROFILE);
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...structuredClone(DEFAULT_PROFILE),
      ...parsed,
      unlockedSkins: {
        ...DEFAULT_PROFILE.unlockedSkins,
        ...(parsed.unlockedSkins || {}),
      },
      equippedSkins: {
        ...DEFAULT_PROFILE.equippedSkins,
        ...(parsed.equippedSkins || {}),
      },
      reticle: {
        ...DEFAULT_PROFILE.reticle,
        ...(parsed.reticle || {}),
      },
      appearance: {
        ...DEFAULT_PROFILE.appearance,
        ...(parsed.appearance || {}),
      },
      damageUpgrades: {
        ...DEFAULT_PROFILE.damageUpgrades,
        ...(parsed.damageUpgrades || {}),
      },
      unlockedExclusiveWeapons: parsed.unlockedExclusiveWeapons || [],
    };
  } catch {
    return structuredClone(DEFAULT_PROFILE);
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}
