export type GameMode = '2v2' | '4v4' | '6v6' | '8v8' | 'ffa';
export type Team = 'A' | 'B';

export type PrimaryWeaponId =
  | 'ar'
  | 'burst_rifle'
  | 'smg'
  | 'shotgun'
  | 'auto_shotgun'
  | 'lmg'
  | 'sniper'
  | 'arctic_sniper'
  | 'nova_rifle'
  | 'phase_carbine'
  | 'scorch_lmg'
  | 'vector_9'
  | 'eclipse_x';
export type PistolId =
  | 'pistol'
  | 'revolver'
  | 'heavy_pistol'
  | 'pulse_pistol'
  | 'rail_pistol'
  | 'shock_pistol'
  | 'nova_revolver'
  | 'meteor_pistol';
export type KnifeId = 'knife';
export type WeaponId = PrimaryWeaponId | PistolId | KnifeId;
export type ExclusiveWeaponId = 'eclipse_x';
export type LoadoutSlot = 1 | 2 | 3;

export type GrenadeId = 'frag' | 'smoke' | 'incendiary' | 'flash' | 'plasma' | 'cluster';
export type SkinId = 'default' | 'neon' | 'carbon' | 'gold' | 'camo';
export type ReticleStyle = 'cross' | 'dot' | 'circle' | 'tactical';

export type HelmetStyle = 'tactical' | 'beanie' | 'cap' | 'visor' | 'hood' | 'juggernaut';
export type VisorStyle = 'none' | 'sunglasses' | 'cyan' | 'nvg' | 'cyber' | 'tactical';
export type ArmorStyle = 'recon' | 'specops' | 'exo';
export type BackpackStyle = 'assault' | 'thruster' | 'blades' | 'none';
export type OutfitStyle = 'desert' | 'swat' | 'mercenary' | 'cyber' | 'arctic' | 'void';
export type MeleeStyle =
  | 'tactical'
  | 'pixel_sword'
  | 'ruby_axe'
  | 'amethyst_sword'
  | 'sapphire_hammer'
  | 'jade_dagger'
  | 'plasma_katana'
  | 'void_sickle'
  | 'ion_claymore'
  | 'ember_spear';

export interface OperatorAppearance {
  outfit?: OutfitStyle;
  helmet: HelmetStyle;
  visor: VisorStyle;
  armor: ArmorStyle;
  backpack: BackpackStyle;
  meleeStyle?: MeleeStyle;
  scarfColor?: string;
  armorColor: string;
  glowColor: string;
  armorPattern?: 'solid' | 'camo' | 'stripes' | 'hex';
  operatorMark?: 'none' | 'wolf' | 'phoenix' | 'viper';
}

export type MapId =
  | 'cargo_dock'
  | 'desert_outpost'
  | 'cyber_grid'
  | 'metro_station'
  | 'rooftop_skyline'
  | 'factory_core'
  | 'snow_bunker'
  | 'jungle_ruins'
  | 'neon_alley'
  | 'reactor_vault';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface WeaponDef {
  id: WeaponId;
  slot: LoadoutSlot;
  name: string;
  shortName: string;
  category: string;
  damage: number;
  headshotMult: number;
  fireRateMs: number;
  magSize: number;
  reloadMs: number;
  range: number;
  pellets: number;
  hipSpread: number;
  adsSpread: number;
  adsFov: number;
  moveSpeedMult: number;
  auto: boolean;
  recoilPitch: number;
  recoilYaw: number;
  tracerColor: string;
  isMelee?: boolean;
  hasScope?: boolean;
  isExclusive?: boolean;
  oneShot?: boolean;
}

export interface MeleeDef {
  id: MeleeStyle;
  name: string;
  shortName: string;
  category: string;
  color: string;
}

export interface GrenadeDef {
  id: GrenadeId;
  name: string;
  shortName: string;
  description: string;
  fuseMs: number;
  radius: number;
  damage: number;
  durationMs: number;
  color: string;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  price: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
  pattern: 'solid' | 'stripes' | 'hex' | 'camo' | 'gold';
}

export interface ReticleConfig {
  style: ReticleStyle;
  color: string;
  size: number;
}

export interface PlayerProfile {
  nickname: string;
  linkedEmail?: string;
  coins: number;
  kills: number;
  deaths: number;
  wins: number;
  matchesPlayed: number;
  mapasJugados: number;
  unlockedSkins: Record<string, SkinId[]>;
  equippedSkins: Record<WeaponId | 'grenade', SkinId>;
  reticle: ReticleConfig;
  selectedPrimary: PrimaryWeaponId;
  selectedPistol: PistolId;
  selectedGrenade: GrenadeId;
  appearance: OperatorAppearance;
  voiceMode: 'ptt' | 'open' | 'muted';
  sensitivity: number;
  masterMuted: boolean;
  damageUpgrades?: Partial<Record<WeaponId, number>>;
  unlockedExclusiveWeapons?: ExclusiveWeaponId[];
}

export interface RoomSummary {
  id: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  mapName: string;
  realPlayers: number;
  botCount: number;
  maxPlayers: number;
  hasPassword: boolean;
  scoreA: number;
  scoreB: number;
  scoreLimit: number;
  timeRemainingSec: number;
  phase: 'waiting' | 'playing' | 'voting';
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  kills: number;
  damage: number;
}

export interface PlayerSnapshot {
  id: string;
  name: string;
  team: Team;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sliding?: boolean;
  sprinting: boolean;
  ads: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  spawnProtectionRemainingMs?: number;
  weaponId: WeaponId;
  skinId: SkinId;
  appearance?: OperatorAppearance;
  damageUpgradeLevel?: number;
  kills: number;
  deaths: number;
  speaking?: boolean;
}

export interface GrenadeEntity {
  id: string;
  type: GrenadeId;
  ownerId: string;
  team: Team;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  detonated: boolean;
  detonateAt: number;
  expireAt: number;
  isMini?: boolean;
}

export interface BarrelState {
  id: string;
  x: number;
  y: number;
  z: number;
  intact: boolean;
}

export interface LootChestState {
  id: string;
  x: number;
  y: number;
  z: number;
  opened: boolean;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponLabel: string;
  headshot: boolean;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderTeam: Team | 'SYSTEM';
  channel: 'global' | 'room';
  text: string;
  timestamp: number;
}

export interface MapVoteOption {
  mapId: MapId;
  name: string;
  subtitle: string;
  votes: number;
}

export interface RoomStatePayload {
  roomId: string;
  roomName: string;
  ownerPlayerId?: string;
  mode: GameMode;
  mapId: MapId;
  phase: 'waiting' | 'playing' | 'voting';
  scoreA: number;
  scoreB: number;
  scoreLimit: number;
  timeRemainingSec: number;
  players: PlayerSnapshot[];
  grenades: GrenadeEntity[];
  barrels?: BarrelState[];
  lootChest?: LootChestState;
  voteOptions?: MapVoteOption[];
  voteRemainingSec?: number;
  winnerTeam?: Team | 'DRAW';
  winnerPlayerId?: string;
  serverTime: number;
}

export type ClientMessage =
  | { type: 'lobby:list' }
  | {
      type: 'room:create';
      name: string;
      mode: GameMode;
      mapId: MapId;
      password?: string;
      scoreLimit: number;
      timeLimitMin: number;
      nickname: string;
      weaponId: WeaponId;
      skinId: SkinId;
      appearance?: OperatorAppearance;
      damageUpgradeLevel?: number;
    }
  | {
      type: 'room:join';
      roomId: string;
      password?: string;
      nickname: string;
      weaponId: WeaponId;
      skinId: SkinId;
      appearance?: OperatorAppearance;
      damageUpgradeLevel?: number;
    }
  | {
      type: 'room:quick_join';
      nickname: string;
      weaponId: WeaponId;
      skinId: SkinId;
      appearance?: OperatorAppearance;
      damageUpgradeLevel?: number;
    }
  | { type: 'room:leave' }
  | { type: 'room:start' }
  | { type: 'team:change' }
  | {
      type: 'player:state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      sliding?: boolean;
      sprinting: boolean;
      ads: boolean;
      weaponId: WeaponId;
      skinId: SkinId;
    }
  | {
      type: 'player:shoot';
      origin: Vec3;
      dir: Vec3;
      weaponId: WeaponId;
      hitTargetId?: string;
      hitBarrelId?: string;
      headshot?: boolean;
      hitPoint?: Vec3;
      heavyMelee?: boolean;
      thrownMelee?: boolean;
    }
  | {
      type: 'player:grenade';
      grenadeId: GrenadeId;
      origin: Vec3;
      velocity: Vec3;
    }
  | { type: 'loot:open' }
  | {
      type: 'player:loadout';
      weaponId: WeaponId;
      skinId: SkinId;
      appearance?: OperatorAppearance;
      damageUpgradeLevel?: number;
    }
  | { type: 'match:vote'; mapId: MapId }
  | { type: 'chat:send'; channel: 'global' | 'room'; text: string }
  | { type: 'rtc:signal'; targetId: string; signalType: 'offer' | 'answer' | 'ice'; data: unknown }
  | { type: 'rtc:speaking'; speaking: boolean }
  | { type: 'ping'; t: number };

export type ServerMessage =
  | { type: 'lobby:rooms'; rooms: RoomSummary[] }
  | { type: 'lobby:leaderboard'; entries: LeaderboardEntry[] }
  | { type: 'room:joined'; playerId: string; team: Team; state: RoomStatePayload }
  | { type: 'room:error'; message: string }
  | { type: 'room:state'; state: RoomStatePayload }
  | {
      type: 'player:shot_fx';
      shooterId: string;
      weaponId: WeaponId;
      origin: Vec3;
      endPoint: Vec3;
      hitPlayerId?: string;
      headshot?: boolean;
    }
  | {
      type: 'player:hit_confirm';
      damage: number;
      killed: boolean;
      headshot: boolean;
      coinsEarned: number;
      victimName: string;
    }
  | {
      type: 'player:damaged';
      attackerName: string;
      damage: number;
      hp: number;
    }
  | {
      type: 'player:flash';
      intensity: number;
      durationMs: number;
    }
  | {
      type: 'player:slow';
      durationMs: number;
    }
  | { type: 'loot:result'; obtained: boolean; weaponId?: WeaponId }
  | {
      type: 'barrel:hit';
      barrelId: string;
      x: number;
      y: number;
      z: number;
      hpPct: number;
    }
  | {
      type: 'barrel:exploded';
      barrelId: string;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'player:respawn';
      spawn: Vec3;
      hp: number;
    }
  | { type: 'killfeed:event'; item: KillFeedItem }
  | { type: 'chat:message'; msg: ChatMessage }
  | {
      type: 'match:ended';
      winnerTeam: Team | 'DRAW';
      winnerPlayerId?: string;
      coinsEarned: number;
      voteOptions: MapVoteOption[];
    }
  | { type: 'match:map_changed'; mapId: MapId; state: RoomStatePayload }
  | { type: 'rtc:signal'; fromId: string; signalType: 'offer' | 'answer' | 'ice'; data: unknown }
  | { type: 'rtc:speaking'; playerId: string; speaking: boolean }
  | { type: 'pong'; t: number };
