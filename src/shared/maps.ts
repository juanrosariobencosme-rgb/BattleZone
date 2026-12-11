import type { MapId, Vec3 } from './types';

export type MapBlockKind =
  | 'container'
  | 'crate'
  | 'wall'
  | 'pillar'
  | 'platform'
  | 'ramp'
  | 'silo'
  | 'arch'
  | 'barrel'
  | 'barrier'
  | 'sandbag'
  | 'tree'
  | 'train'
  | 'neon_sign'
  | 'generator'
  | 'antenna';

export type RampDir = 'posX' | 'negX' | 'posZ' | 'negZ';

export interface MapBlock {
  x: number;
  y: number; // bottom Y
  z: number;
  w: number;
  h: number;
  d: number;
  kind: MapBlockKind;
  color: number;
  accent?: number;
  metalness?: number;
  roughness?: number;
  label?: string;
  rampDir?: RampDir; // direction going UP
}

export interface MapTheme {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  groundColor: number;
  groundAccent: number;
  ambientSky: number;
  ambientGround: number;
  sunColor: number;
  sunIntensity: number;
  accentColor: string;
  indoor: boolean;
  surroundKind:
    | 'harbor'
    | 'dunes'
    | 'grid'
    | 'tunnel'
    | 'skyline'
    | 'industrial'
    | 'snow'
    | 'jungle'
    | 'alley'
    | 'reactor';
}

export interface GameMapDef {
  id: MapId;
  name: string;
  subtitle: string;
  bounds: { halfX: number; halfZ: number };
  theme: MapTheme;
  blocks: MapBlock[];
  spawnsA: Vec3[];
  spawnsB: Vec3[];
  waypoints: Vec3[];
  lootChest?: Vec3;
}

function makeArenaBase(
  id: MapId,
  name: string,
  subtitle: string,
  halfX: number,
  halfZ: number,
  theme: MapTheme,
  blocks: MapBlock[],
  extraWaypoints: Vec3[] = [],
  lootChest?: Vec3
): GameMapDef {
  const spawnsA: Vec3[] = [
    { x: -halfX + 7, y: 0, z: -18 },
    { x: -halfX + 7, y: 0, z: 0 },
    { x: -halfX + 7, y: 0, z: 18 },
    { x: -halfX + 12, y: 0, z: -9 },
    { x: -halfX + 12, y: 0, z: 9 },
  ];
  const spawnsB: Vec3[] = [
    { x: halfX - 7, y: 0, z: -18 },
    { x: halfX - 7, y: 0, z: 0 },
    { x: halfX - 7, y: 0, z: 18 },
    { x: halfX - 12, y: 0, z: -9 },
    { x: halfX - 12, y: 0, z: 9 },
  ];
  const waypoints: Vec3[] = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: -halfZ * 0.68 },
    { x: 0, y: 0, z: halfZ * 0.68 },
    { x: -halfX * 0.55, y: 0, z: -halfZ * 0.52 },
    { x: -halfX * 0.55, y: 0, z: halfZ * 0.52 },
    { x: halfX * 0.55, y: 0, z: -halfZ * 0.52 },
    { x: halfX * 0.55, y: 0, z: halfZ * 0.52 },
    { x: -halfX * 0.28, y: 0, z: -halfZ * 0.25 },
    { x: halfX * 0.28, y: 0, z: halfZ * 0.25 },
    { x: -halfX * 0.28, y: 0, z: halfZ * 0.25 },
    { x: halfX * 0.28, y: 0, z: -halfZ * 0.25 },
    ...extraWaypoints,
  ];
  return {
    id,
    name,
    subtitle,
    bounds: { halfX, halfZ },
    theme,
    blocks,
    spawnsA,
    spawnsB,
    waypoints,
    lootChest,
  };
}

/**
 * Computes walkable ground elevation at (x, z) for ramps, elevated decks, roofs, containers, and stepped crates.
 */
export function getSupportHeightAt(x: number, z: number, curY: number, mapId: MapId): number {
  const map = getMapDef(mapId);
  let bestY = 0;
  for (const b of map.blocks) {
    if (
      x < b.x - b.w / 2 - 0.35 ||
      x > b.x + b.w / 2 + 0.35 ||
      z < b.z - b.d / 2 - 0.35 ||
      z > b.z + b.d / 2 + 0.35
    ) {
      continue;
    }

    if (b.kind === 'ramp' && b.rampDir) {
      let t = 0;
      if (b.rampDir === 'posX') t = (x - (b.x - b.w / 2)) / b.w;
      else if (b.rampDir === 'negX') t = (b.x + b.w / 2 - x) / b.w;
      else if (b.rampDir === 'posZ') t = (z - (b.z - b.d / 2)) / b.d;
      else t = (b.z + b.d / 2 - z) / b.d;
      const surfaceY = b.y + Math.max(0, Math.min(1, t)) * b.h;
      if (curY >= surfaceY - 1.0 && surfaceY > bestY) {
        bestY = surfaceY;
      }
    } else if (
      b.kind === 'platform' ||
      b.kind === 'container' ||
      b.kind === 'crate' ||
      b.kind === 'train'
    ) {
      const topY = b.y + b.h;
      if (curY >= topY - 0.72 && topY > bestY) {
        bestY = topY;
      }
    }
  }
  return bestY;
}

export function getArchSubBoxes(
  b: MapBlock
): Array<{ x: number; y: number; z: number; w: number; h: number; d: number }> {
  const alongZ = b.d >= b.w;
  const colThick = Math.min(1.8, (alongZ ? b.d : b.w) * 0.22);
  const beamH = b.h * 0.25;
  const colH = b.h - beamH;
  if (alongZ) {
    const offset = b.d / 2 - colThick / 2;
    return [
      { x: b.x, y: b.y, z: b.z - offset, w: b.w, h: colH, d: colThick },
      { x: b.x, y: b.y, z: b.z + offset, w: b.w, h: colH, d: colThick },
      { x: b.x, y: b.y + colH, z: b.z, w: b.w, h: beamH, d: b.d },
    ];
  }
  const offset = b.w / 2 - colThick / 2;
  return [
    { x: b.x - offset, y: b.y, z: b.z, w: colThick, h: colH, d: b.d },
    { x: b.x + offset, y: b.y, z: b.z, w: colThick, h: colH, d: b.d },
    { x: b.x, y: b.y + colH, z: b.z, w: b.w, h: beamH, d: b.d },
  ];
}

export function getBarrelId(blockIndex: number): string {
  return `b_${blockIndex}`;
}

export function getMapBarrels(mapId: MapId): Array<{ id: string; block: MapBlock }> {
  const map = getMapDef(mapId);
  const out: Array<{ id: string; block: MapBlock }> = [];
  for (let i = 0; i < map.blocks.length; i++) {
    if (map.blocks[i].kind === 'barrel') {
      out.push({ id: getBarrelId(i), block: map.blocks[i] });
    }
  }
  return out;
}

/**
 * Shared collision check ignoring ramps and allowing players to walk UNDER elevated platforms/bridges (when y > 0)
 * as well as stand ON TOP of platforms/containers/crates. Destroyed barrels are ignored when intactBarrelIds is supplied.
 */
export function collidesWithBlocks(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  mapId: MapId,
  intactBarrelIds?: Set<string>
): boolean {
  const map = getMapDef(mapId);
  if (Math.abs(x) > map.bounds.halfX - radius || Math.abs(z) > map.bounds.halfZ - radius) {
    return true;
  }
  const hitsBox = (bx: number, by: number, bz: number, bw: number, bh: number, bd: number) => {
    const minX = bx - bw / 2 - radius;
    const maxX = bx + bw / 2 + radius;
    const minZ = bz - bd / 2 - radius;
    const maxZ = bz + bd / 2 + radius;
    const minY = by;
    const maxY = by + bh;
    return x > minX && x < maxX && z > minZ && z < maxZ && y < maxY - 0.25 && y + height > minY;
  };

  for (let i = 0; i < map.blocks.length; i++) {
    const b = map.blocks[i];
    if (b.kind === 'ramp') continue;
    if (b.kind === 'barrel' && intactBarrelIds && !intactBarrelIds.has(getBarrelId(i))) {
      continue;
    }
    if (b.kind === 'arch') {
      for (const sub of getArchSubBoxes(b)) {
        if (hitsBox(sub.x, sub.y, sub.z, sub.w, sub.h, sub.d)) return true;
      }
      continue;
    }
    if (hitsBox(b.x, b.y, b.z, b.w, b.h, b.d)) {
      return true;
    }
  }
  return false;
}

/**
 * Helper to create a climbable stepped crate stack next to containers or roofs.
 */
function climbStack(x: number, z: number, dir: 'posX' | 'negX' | 'posZ' | 'negZ', color = 0x92400e): MapBlock[] {
  const dx = dir === 'posX' ? 2.2 : dir === 'negX' ? -2.2 : 0;
  const dz = dir === 'posZ' ? 2.2 : dir === 'negZ' ? -2.2 : 0;
  return [
    { x, y: 0, z, w: 2.1, h: 1.15, d: 2.1, kind: 'crate', color },
    { x: x + dx, y: 0, z: z + dz, w: 2.1, h: 2.25, d: 2.1, kind: 'crate', color },
  ];
}

/**
 * Helper for an L-shaped tactical hiding pocket (two perpendicular walls + optional crate inside).
 */
function lPocket(
  x: number,
  z: number,
  sx: 1 | -1,
  sz: 1 | -1,
  color: number,
  accent: number,
  h = 2.6
): MapBlock[] {
  return [
    { x: x + sx * 2.2, y: 0, z, w: 4.8, h, d: 1.0, kind: 'wall', color, accent },
    { x, y: 0, z: z + sz * 2.2, w: 1.0, h, d: 4.8, kind: 'wall', color, accent },
    { x: x + sx * 1.4, y: 0, z: z + sz * 1.4, w: 1.5, h: 1.25, d: 1.5, kind: 'crate', color: 0x78350f, accent },
  ];
}

/**
 * Helper for a roofed tactical bunker hideout with open flanking entryways.
 */
function hideShelter(x: number, z: number, color: number, accent: number): MapBlock[] {
  return [
    { x, y: 2.75, z, w: 7.4, h: 0.45, d: 7.4, kind: 'platform', color, accent },
    { x: x - 3.1, y: 0, z: z - 1.7, w: 1.1, h: 2.75, d: 3.4, kind: 'wall', color, accent },
    { x: x + 3.1, y: 0, z: z + 1.7, w: 1.1, h: 2.75, d: 3.4, kind: 'wall', color, accent },
    { x: x, y: 0, z: z - 3.1, w: 3.6, h: 1.35, d: 1.0, kind: 'barrier', color, accent },
    { x: x, y: 0, z: z + 3.1, w: 3.6, h: 1.35, d: 1.0, kind: 'barrier', color, accent },
  ];
}

function hazardBarrel(x: number, z: number, y = 0): MapBlock {
  return { x, y, z, w: 1.25, h: 1.48, d: 1.25, kind: 'barrel', color: 0xdc2626, accent: 0xfacc15 };
}

export const MAPS: Record<MapId, GameMapDef> = {
  cargo_dock: makeArenaBase(
    'cargo_dock',
    'Cargo Dock',
    'Mega puerto logístico con torres grúa, pasarelas dobles, búnkeres y contenedores escalables',
    72,
    54,
    {
      skyTop: 0x164278,
      skyHorizon: 0x9bd4fa,
      fogColor: 0x7cb4dc,
      fogDensity: 0.0042,
      groundColor: 0x374151,
      groundAccent: 0xf59e0b,
      ambientSky: 0xc2e5ff,
      ambientGround: 0x263140,
      sunColor: 0xfff4d6,
      sunIntensity: 1.8,
      accentColor: '#f59e0b',
      indoor: false,
      surroundKind: 'harbor',
    },
    [
      // Central elevated overpass bridge (walk under + fight above)
      { x: 0, y: 2.9, z: 0, w: 16, h: 0.55, d: 13, kind: 'platform', color: 0x475569, accent: 0xf59e0b },
      { x: -13, y: 0, z: 0, w: 10, h: 3.45, d: 6.5, kind: 'ramp', color: 0x64748b, accent: 0xf59e0b, rampDir: 'posX' },
      { x: 13, y: 0, z: 0, w: 10, h: 3.45, d: 6.5, kind: 'ramp', color: 0x64748b, accent: 0xf59e0b, rampDir: 'negX' },
      // Support pillars for central bridge
      { x: -6.2, y: 0, z: -5.2, w: 1.5, h: 2.9, d: 1.5, kind: 'pillar', color: 0x1e293b, accent: 0xf59e0b },
      { x: 6.2, y: 0, z: -5.2, w: 1.5, h: 2.9, d: 1.5, kind: 'pillar', color: 0x1e293b, accent: 0xf59e0b },
      { x: -6.2, y: 0, z: 5.2, w: 1.5, h: 2.9, d: 1.5, kind: 'pillar', color: 0x1e293b, accent: 0xf59e0b },
      { x: 6.2, y: 0, z: 5.2, w: 1.5, h: 2.9, d: 1.5, kind: 'pillar', color: 0x1e293b, accent: 0xf59e0b },

      // North & South Sniper Towers (climbable via long ramps + cover walls on top)
      { x: -24, y: 3.6, z: -34, w: 11, h: 0.55, d: 9, kind: 'platform', color: 0x334155, accent: 0x22d3ee },
      { x: -13.5, y: 0, z: -34, w: 10, h: 4.15, d: 5.0, kind: 'ramp', color: 0x475569, accent: 0x22d3ee, rampDir: 'negX' },
      { x: -24, y: 4.15, z: -29.8, w: 9, h: 1.1, d: 0.6, kind: 'barrier', color: 0x475569, accent: 0x22d3ee },
      { x: 24, y: 3.6, z: 34, w: 11, h: 0.55, d: 9, kind: 'platform', color: 0x334155, accent: 0xf97316 },
      { x: 13.5, y: 0, z: 34, w: 10, h: 4.15, d: 5.0, kind: 'ramp', color: 0x475569, accent: 0xf97316, rampDir: 'posX' },
      { x: 24, y: 4.15, z: 29.8, w: 9, h: 1.1, d: 0.6, kind: 'barrier', color: 0x475569, accent: 0xf97316 },

      // Tactical hiding bunkers on east/west flanks (roof + walls with peek gaps)
      { x: -34, y: 2.7, z: 22, w: 10, h: 0.5, d: 9, kind: 'platform', color: 0x475569, accent: 0xf59e0b },
      { x: -29.5, y: 0, z: 22, w: 1.1, h: 2.7, d: 6.2, kind: 'wall', color: 0x334155, accent: 0xf59e0b },
      { x: -34, y: 0, z: 17.8, w: 6.5, h: 2.7, d: 1.1, kind: 'wall', color: 0x334155, accent: 0xf59e0b },
      { x: 34, y: 2.7, z: -22, w: 10, h: 0.5, d: 9, kind: 'platform', color: 0x475569, accent: 0xf59e0b },
      { x: 29.5, y: 0, z: -22, w: 1.1, h: 2.7, d: 6.2, kind: 'wall', color: 0x334155, accent: 0xf59e0b },
      { x: 34, y: 0, z: -17.8, w: 6.5, h: 2.7, d: 1.1, kind: 'wall', color: 0x334155, accent: 0xf59e0b },

      // Stacked climbable shipping containers across mid & flanks
      { x: -25, y: 0, z: -15, w: 12, h: 3.1, d: 3.6, kind: 'container', color: 0xb91c1c, accent: 0xfef08a, label: 'WS-01' },
      ...climbStack(-33.5, -15, 'posX'),
      { x: 25, y: 0, z: 15, w: 12, h: 3.1, d: 3.6, kind: 'container', color: 0x1d4ed8, accent: 0x93c5fd, label: 'OCEAN' },
      ...climbStack(33.5, 15, 'negX'),
      { x: -24, y: 0, z: 13, w: 3.6, h: 3.1, d: 11, kind: 'container', color: 0xea580c, accent: 0xfed7aa, label: 'PORT-4' },
      { x: 24, y: 0, z: -13, w: 3.6, h: 3.1, d: 11, kind: 'container', color: 0x047857, accent: 0x6ee7b7, label: 'DOCK-7' },
      { x: 0, y: 0, z: -26, w: 12, h: 3.1, d: 3.6, kind: 'container', color: 0xd97706, accent: 0xfffbeb, label: 'NORTH' },
      { x: 0, y: 3.1, z: -26, w: 11, h: 3.0, d: 3.4, kind: 'container', color: 0x991b1b, accent: 0xfef08a, label: 'VIPER' },
      { x: 0, y: 0, z: 26, w: 12, h: 3.1, d: 3.6, kind: 'container', color: 0x1e40af, accent: 0xbfdbfe, label: 'SOUTH' },
      { x: -46, y: 0, z: 0, w: 3.6, h: 3.1, d: 11, kind: 'container', color: 0x0f766e, accent: 0x5eead4, label: 'ALPHA' },
      { x: 46, y: 0, z: 0, w: 3.6, h: 3.1, d: 11, kind: 'container', color: 0x9a3412, accent: 0xfdba74, label: 'OMEGA' },

      // Industrial silos & gantry arches
      { x: -42, y: 0, z: -32, w: 5.5, h: 10.5, d: 5.5, kind: 'silo', color: 0x64748b, accent: 0xf59e0b },
      { x: 42, y: 0, z: 32, w: 5.5, h: 10.5, d: 5.5, kind: 'silo', color: 0x64748b, accent: 0xf59e0b },
      { x: 0, y: 0, z: -40, w: 2.6, h: 7.2, d: 9.5, kind: 'arch', color: 0xeab308, accent: 0x1e293b },
      { x: 0, y: 0, z: 40, w: 2.6, h: 7.2, d: 9.5, kind: 'arch', color: 0xeab308, accent: 0x1e293b },

      // Slide-friendly waist-high barriers, L-pocket hiding spots, crates & explosive barrels
      { x: -11, y: 0, z: -13, w: 1.2, h: 1.35, d: 6.5, kind: 'barrier', color: 0x64748b, accent: 0xf59e0b },
      { x: 11, y: 0, z: 13, w: 1.2, h: 1.35, d: 6.5, kind: 'barrier', color: 0x64748b, accent: 0xf59e0b },
      ...lPocket(-44, -18, 1, 1, 0x334155, 0xf59e0b),
      ...lPocket(44, 18, -1, -1, 0x334155, 0xf59e0b),
      ...lPocket(-16, 36, 1, -1, 0x334155, 0x22d3ee),
      ...lPocket(16, -36, -1, 1, 0x334155, 0xf97316),
      { x: -48, y: 0, z: -18, w: 2.5, h: 1.6, d: 2.5, kind: 'crate', color: 0x92400e },
      { x: 48, y: 0, z: 18, w: 2.5, h: 1.6, d: 2.5, kind: 'crate', color: 0x92400e },
      hazardBarrel(-7, 15),
      hazardBarrel(7, -15),
      hazardBarrel(-16, 26),
      hazardBarrel(16, -26),
      hazardBarrel(-24, -4),
      hazardBarrel(24, 4),
      hazardBarrel(0, 3.45 - 0.0 + 0, 3.45),
      { x: -18, y: 0, z: 22, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x334155, accent: 0xf59e0b },
      { x: 18, y: 0, z: -22, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x475569, accent: 0x22d3ee },
    ],
    [
      { x: 0, y: 3.45, z: 0 },
      { x: -24, y: 4.15, z: -34 },
      { x: 24, y: 4.15, z: 34 },
      { x: -34, y: 0, z: 22 },
      { x: 34, y: 0, z: -22 },
    ],
    { x: 0, y: 0, z: 10 }
  ),

  desert_outpost: makeArenaBase(
    'desert_outpost',
    'Desert Outpost',
    'Ciudadela fortificada del desierto con torreones, oasis, catacumbas y arcos de piedra',
    70,
    52,
    {
      skyTop: 0x1d4ed8,
      skyHorizon: 0xf7c580,
      fogColor: 0xe4b578,
      fogDensity: 0.0046,
      groundColor: 0xc9a36a,
      groundAccent: 0x9a6d38,
      ambientSky: 0xffe8c2,
      ambientGround: 0x7c5832,
      sunColor: 0xfff1c9,
      sunIntensity: 1.85,
      accentColor: '#eab308',
      indoor: false,
      surroundKind: 'dunes',
    },
    [
      // Central tiered sandstone citadel (hollow inside for close-quarters + walkable roof)
      { x: 0, y: 2.8, z: 0, w: 15, h: 0.55, d: 15, kind: 'platform', color: 0xb08754, accent: 0x7c5832 },
      { x: 0, y: 0, z: -12.5, w: 6, h: 3.35, d: 10, kind: 'ramp', color: 0xa37a47, rampDir: 'posZ' },
      { x: 0, y: 0, z: 12.5, w: 6, h: 3.35, d: 10, kind: 'ramp', color: 0xa37a47, rampDir: 'negZ' },
      { x: -6, y: 0, z: -6, w: 2.2, h: 2.8, d: 2.2, kind: 'pillar', color: 0x9a6d38 },
      { x: 6, y: 0, z: -6, w: 2.2, h: 2.8, d: 2.2, kind: 'pillar', color: 0x9a6d38 },
      { x: -6, y: 0, z: 6, w: 2.2, h: 2.8, d: 2.2, kind: 'pillar', color: 0x9a6d38 },
      { x: 6, y: 0, z: 6, w: 2.2, h: 2.8, d: 2.2, kind: 'pillar', color: 0x9a6d38 },

      // Sandstone sniper watchtowers
      { x: -32, y: 3.4, z: -28, w: 10, h: 0.55, d: 10, kind: 'platform', color: 0xb08754, accent: 0x78350f },
      { x: -32, y: 0, z: -18, w: 4.5, h: 3.95, d: 10, kind: 'ramp', color: 0xa37a47, rampDir: 'negZ' },
      { x: -32, y: 3.95, z: -23.3, w: 8.5, h: 1.0, d: 0.6, kind: 'sandbag', color: 0xb49a6c },
      { x: 32, y: 3.4, z: 28, w: 10, h: 0.55, d: 10, kind: 'platform', color: 0xb08754, accent: 0x78350f },
      { x: 32, y: 0, z: 18, w: 4.5, h: 3.95, d: 10, kind: 'ramp', color: 0xa37a47, rampDir: 'posZ' },
      { x: 32, y: 3.95, z: 23.3, w: 8.5, h: 1.0, d: 0.6, kind: 'sandbag', color: 0xb49a6c },

      // Arches & Market walls
      { x: -22, y: 0, z: 0, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0xb89060, accent: 0x7c5832 },
      { x: 22, y: 0, z: 0, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0xb89060, accent: 0x7c5832 },
      { x: 0, y: 0, z: -32, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0xb89060, accent: 0x7c5832 },
      { x: 0, y: 0, z: 32, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0xb89060, accent: 0x7c5832 },

      // Domed mud-brick silos & hidden alcoves
      { x: -24, y: 0, z: 24, w: 6.5, h: 8.5, d: 6.5, kind: 'silo', color: 0xa37a47, accent: 0x6b4722 },
      { x: 24, y: 0, z: -24, w: 6.5, h: 8.5, d: 6.5, kind: 'silo', color: 0xa37a47, accent: 0x6b4722 },
      { x: -42, y: 0, z: 12, w: 10, h: 3.2, d: 2.2, kind: 'wall', color: 0xb89060, accent: 0x7c5832 },
      { x: 42, y: 0, z: -12, w: 10, h: 3.2, d: 2.2, kind: 'wall', color: 0xb89060, accent: 0x7c5832 },
      { x: -14, y: 0, z: -24, w: 7.5, h: 2.8, d: 2.0, kind: 'wall', color: 0xb89060, accent: 0x7c5832 },
      { x: 14, y: 0, z: 24, w: 7.5, h: 2.8, d: 2.0, kind: 'wall', color: 0xb89060, accent: 0x7c5832 },

      // Sandbags, hiding shelters, L-pockets, crates, oasis palms & explosive barrels
      ...hideShelter(-38, 22, 0xb08754, 0x7c5832),
      ...hideShelter(38, -22, 0xb08754, 0x7c5832),
      ...lPocket(-16, -34, 1, 1, 0xb89060, 0x7c5832),
      ...lPocket(16, 34, -1, -1, 0xb89060, 0x7c5832),
      { x: -12, y: 0, z: 16, w: 5.5, h: 1.3, d: 1.5, kind: 'sandbag', color: 0xb49a6c },
      { x: 12, y: 0, z: -16, w: 5.5, h: 1.3, d: 1.5, kind: 'sandbag', color: 0xb49a6c },
      { x: -38, y: 0, z: -12, w: 5.5, h: 1.3, d: 1.5, kind: 'sandbag', color: 0xb49a6c },
      { x: 38, y: 0, z: 12, w: 5.5, h: 1.3, d: 1.5, kind: 'sandbag', color: 0xb49a6c },
      ...climbStack(-44, -22, 'posX'),
      ...climbStack(44, 22, 'negX'),
      { x: -45, y: 0, z: -34, w: 1.8, h: 7.6, d: 1.8, kind: 'tree', color: 0x16a34a, accent: 0x78350f },
      { x: 45, y: 0, z: 34, w: 1.8, h: 7.6, d: 1.8, kind: 'tree', color: 0x16a34a, accent: 0x78350f },
      { x: -45, y: 0, z: 32, w: 1.8, h: 7.2, d: 1.8, kind: 'tree', color: 0x15803d, accent: 0x78350f },
      { x: 45, y: 0, z: -32, w: 1.8, h: 7.2, d: 1.8, kind: 'tree', color: 0x15803d, accent: 0x78350f },
      hazardBarrel(-13, 0),
      hazardBarrel(13, 0),
      hazardBarrel(-20, -14),
      hazardBarrel(20, 14),
      hazardBarrel(-8, 22),
      hazardBarrel(8, -22),
      { x: -10, y: 0, z: 34, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x9a6d38, accent: 0xeab308 },
      { x: 10, y: 0, z: -34, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x78350f, accent: 0xfacc15 },
    ],
    [
      { x: 0, y: 3.35, z: 0 },
      { x: -32, y: 3.95, z: -28 },
      { x: 32, y: 3.95, z: 28 },
    ]
  ),

  cyber_grid: makeArenaBase(
    'cyber_grid',
    'Cyber Grid',
    'Estadio esport neón de gran escala con pasarelas aéreas, portales y monolitos',
    68,
    52,
    {
      skyTop: 0x040712,
      skyHorizon: 0x0f2547,
      fogColor: 0x09132b,
      fogDensity: 0.0052,
      groundColor: 0x0f172a,
      groundAccent: 0x06b6d4,
      ambientSky: 0x38bdf8,
      ambientGround: 0x1e1b4b,
      sunColor: 0x7dd3fc,
      sunIntensity: 1.6,
      accentColor: '#06b6d4',
      indoor: false,
      surroundKind: 'grid',
    },
    [
      // Central elevated ring platform + 4 symmetrical ramps
      { x: 0, y: 2.8, z: 0, w: 16, h: 0.5, d: 16, kind: 'platform', color: 0x1e293b, accent: 0x06b6d4 },
      { x: -13, y: 0, z: 0, w: 10, h: 3.3, d: 5.5, kind: 'ramp', color: 0x0f172a, accent: 0x06b6d4, rampDir: 'posX' },
      { x: 13, y: 0, z: 0, w: 10, h: 3.3, d: 5.5, kind: 'ramp', color: 0x0f172a, accent: 0xf59e0b, rampDir: 'negX' },
      { x: 0, y: 3.3, z: 0, w: 3.8, h: 5.2, d: 3.8, kind: 'silo', color: 0x0f172a, accent: 0x22d3ee },

      // Elevated side wing balconies
      { x: -24, y: 2.6, z: -26, w: 14, h: 0.5, d: 8, kind: 'platform', color: 0x1e293b, accent: 0x06b6d4 },
      { x: -24, y: 0, z: -17, w: 5.5, h: 3.1, d: 10, kind: 'ramp', color: 0x0f172a, accent: 0x06b6d4, rampDir: 'negZ' },
      { x: 24, y: 2.6, z: 26, w: 14, h: 0.5, d: 8, kind: 'platform', color: 0x1e293b, accent: 0xf59e0b },
      { x: 24, y: 0, z: 17, w: 5.5, h: 3.1, d: 10, kind: 'ramp', color: 0x0f172a, accent: 0xf59e0b, rampDir: 'posZ' },

      // Neon arches & team monoliths
      { x: -28, y: 0, z: 18, w: 2.8, h: 6.5, d: 11, kind: 'arch', color: 0x1e293b, accent: 0x06b6d4 },
      { x: 28, y: 0, z: -18, w: 2.8, h: 6.5, d: 11, kind: 'arch', color: 0x1e293b, accent: 0xf59e0b },
      { x: 0, y: 0, z: -34, w: 10, h: 4.5, d: 2.8, kind: 'neon_sign', color: 0x0f172a, accent: 0x22d3ee, label: 'ALPHA' },
      { x: 0, y: 0, z: 34, w: 10, h: 4.5, d: 2.8, kind: 'neon_sign', color: 0x0f172a, accent: 0xf59e0b, label: 'OMEGA' },

      // Angled holographic barriers, hiding bunkers, server pockets & explosive barrels
      ...hideShelter(-38, -22, 0x1e293b, 0x06b6d4),
      ...hideShelter(38, 22, 0x1e293b, 0xf59e0b),
      ...lPocket(-16, -24, 1, 1, 0x0f172a, 0x06b6d4),
      ...lPocket(16, 24, -1, -1, 0x0f172a, 0xf59e0b),
      { x: -16, y: 0, z: 16, w: 10, h: 2.0, d: 1.8, kind: 'barrier', color: 0x1e293b, accent: 0x06b6d4 },
      { x: 16, y: 0, z: -16, w: 10, h: 2.0, d: 1.8, kind: 'barrier', color: 0x1e293b, accent: 0xf59e0b },
      { x: -42, y: 0, z: 0, w: 2.2, h: 2.4, d: 10, kind: 'barrier', color: 0x1e293b, accent: 0x38bdf8 },
      { x: 42, y: 0, z: 0, w: 2.2, h: 2.4, d: 10, kind: 'barrier', color: 0x1e293b, accent: 0xf59e0b },
      { x: -40, y: 0, z: -24, w: 3.0, h: 2.4, d: 3.0, kind: 'crate', color: 0x1e293b, accent: 0x38bdf8 },
      { x: 40, y: 0, z: 24, w: 3.0, h: 2.4, d: 3.0, kind: 'crate', color: 0x1e293b, accent: 0xf59e0b },
      hazardBarrel(-11, 11),
      hazardBarrel(11, -11),
      hazardBarrel(-24, 5),
      hazardBarrel(24, -5),
      hazardBarrel(0, -19),
      hazardBarrel(0, 19),
      { x: -34, y: 0, z: 34, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x0f172a, accent: 0x06b6d4 },
      { x: 34, y: 0, z: -34, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x1e293b, accent: 0xf59e0b },
    ],
    [
      { x: 0, y: 3.3, z: 0 },
      { x: -24, y: 3.1, z: -26 },
      { x: 24, y: 3.1, z: 26 },
    ]
  ),

  metro_station: makeArenaBase(
    'metro_station',
    'Metro Station',
    'Gran estación subterránea multinivel con trenes escalables, túneles laterales y puentes',
    74,
    50,
    {
      skyTop: 0x0f172a,
      skyHorizon: 0x1e293b,
      fogColor: 0x141d2e,
      fogDensity: 0.0062,
      groundColor: 0x334155,
      groundAccent: 0xfacc15,
      ambientSky: 0xcbd5e1,
      ambientGround: 0x1e293b,
      sunColor: 0xf1f5f9,
      sunIntensity: 1.6,
      accentColor: '#facc15',
      indoor: true,
      surroundKind: 'tunnel',
    },
    [
      // Four metro train cars creating central alleys & climbable roofs
      { x: -16, y: 0, z: 0, w: 22, h: 3.5, d: 4.0, kind: 'train', color: 0x334155, accent: 0xfacc15 },
      { x: 16, y: 0, z: 0, w: 22, h: 3.5, d: 4.0, kind: 'train', color: 0x334155, accent: 0x38bdf8 },
      ...climbStack(-30, 0, 'posX', 0x334155),
      ...climbStack(30, 0, 'negX', 0x334155),

      // North & South Pedestrian Skybridges
      { x: 0, y: 3.2, z: -24, w: 20, h: 0.5, d: 7.5, kind: 'platform', color: 0x475569, accent: 0xfacc15 },
      { x: -15, y: 0, z: -24, w: 10, h: 3.7, d: 5.5, kind: 'ramp', color: 0x64748b, accent: 0xfacc15, rampDir: 'posX' },
      { x: 15, y: 0, z: -24, w: 10, h: 3.7, d: 5.5, kind: 'ramp', color: 0x64748b, accent: 0xfacc15, rampDir: 'negX' },

      { x: 0, y: 3.2, z: 24, w: 20, h: 0.5, d: 7.5, kind: 'platform', color: 0x475569, accent: 0x38bdf8 },
      { x: -15, y: 0, z: 24, w: 10, h: 3.7, d: 5.5, kind: 'ramp', color: 0x64748b, accent: 0x38bdf8, rampDir: 'posX' },
      { x: 15, y: 0, z: 24, w: 10, h: 3.7, d: 5.5, kind: 'ramp', color: 0x64748b, accent: 0x38bdf8, rampDir: 'negX' },

      // Structural station pillars, ticket kiosk hideouts, flank pockets & explosive barrels
      ...lPocket(-44, -22, 1, 1, 0x334155, 0xfacc15),
      ...lPocket(44, 22, -1, -1, 0x334155, 0x38bdf8),
      ...hideShelter(-42, 20, 0x475569, 0xfacc15),
      ...hideShelter(42, -20, 0x475569, 0x38bdf8),
      { x: -28, y: 0, z: -13, w: 2.5, h: 9.0, d: 2.5, kind: 'pillar', color: 0x475569, accent: 0xfacc15 },
      { x: 28, y: 0, z: -13, w: 2.5, h: 9.0, d: 2.5, kind: 'pillar', color: 0x475569, accent: 0xfacc15 },
      { x: -28, y: 0, z: 13, w: 2.5, h: 9.0, d: 2.5, kind: 'pillar', color: 0x475569, accent: 0x38bdf8 },
      { x: 28, y: 0, z: 13, w: 2.5, h: 9.0, d: 2.5, kind: 'pillar', color: 0x475569, accent: 0x38bdf8 },
      { x: 0, y: 0, z: -12, w: 8.5, h: 1.5, d: 1.4, kind: 'barrier', color: 0x64748b, accent: 0xfacc15 },
      { x: 0, y: 0, z: 12, w: 8.5, h: 1.5, d: 1.4, kind: 'barrier', color: 0x64748b, accent: 0x38bdf8 },
      { x: -45, y: 0, z: -14, w: 3.5, h: 2.2, d: 4.5, kind: 'crate', color: 0x1e293b, accent: 0xfacc15 },
      { x: 45, y: 0, z: 14, w: 3.5, h: 2.2, d: 4.5, kind: 'crate', color: 0x1e293b, accent: 0xfacc15 },
      hazardBarrel(-8, -10),
      hazardBarrel(8, 10),
      hazardBarrel(-22, 16),
      hazardBarrel(22, -16),
      hazardBarrel(0, 0),
      { x: -34, y: 0, z: 0, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x334155, accent: 0xfacc15 },
      { x: 34, y: 0, z: 0, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x475569, accent: 0x38bdf8 },
    ],
    [
      { x: 0, y: 3.7, z: -24 },
      { x: 0, y: 3.7, z: 24 },
      { x: -16, y: 3.5, z: 0 },
      { x: 16, y: 3.5, z: 0 },
    ]
  ),

  rooftop_skyline: makeArenaBase(
    'rooftop_skyline',
    'Rooftop Skyline',
    'Complejo de rascacielos conectados con helipuerto central, salas HVAC y puentes aéreos',
    70,
    52,
    {
      skyTop: 0x1e1b4b,
      skyHorizon: 0xf97316,
      fogColor: 0xb95f3c,
      fogDensity: 0.0044,
      groundColor: 0x3e4756,
      groundAccent: 0xfbbf24,
      ambientSky: 0xfdba74,
      ambientGround: 0x1e293b,
      sunColor: 0xffedd5,
      sunIntensity: 1.75,
      accentColor: '#fb923c',
      indoor: false,
      surroundKind: 'skyline',
    },
    [
      // Raised central Helipad + 2 bridges
      { x: 0, y: 2.5, z: 0, w: 16, h: 0.5, d: 16, kind: 'platform', color: 0x475569, accent: 0xfacc15 },
      { x: -12.5, y: 0, z: 0, w: 9, h: 3.0, d: 6, kind: 'ramp', color: 0x64748b, accent: 0xfacc15, rampDir: 'posX' },
      { x: 12.5, y: 0, z: 0, w: 9, h: 3.0, d: 6, kind: 'ramp', color: 0x64748b, accent: 0xfacc15, rampDir: 'negX' },
      // Second-tier Penthouse overlooking helipad
      { x: 0, y: 3.2, z: -32, w: 16, h: 0.5, d: 10, kind: 'platform', color: 0x334155, accent: 0xf97316 },
      { x: 0, y: 0, z: -22.5, w: 6, h: 3.7, d: 9, kind: 'ramp', color: 0x475569, accent: 0xf97316, rampDir: 'negZ' },
      { x: 0, y: 3.2, z: 32, w: 16, h: 0.5, d: 10, kind: 'platform', color: 0x334155, accent: 0x38bdf8 },
      { x: 0, y: 0, z: 22.5, w: 6, h: 3.7, d: 9, kind: 'ramp', color: 0x475569, accent: 0x38bdf8, rampDir: 'posZ' },

      // HVAC units (climbable) & water/turbine silos
      { x: -26, y: 0, z: -18, w: 7.5, h: 3.2, d: 5.0, kind: 'container', color: 0x64748b, accent: 0xf97316, label: 'HVAC-1' },
      ...climbStack(-32, -18, 'posX'),
      { x: 26, y: 0, z: 18, w: 7.5, h: 3.2, d: 5.0, kind: 'container', color: 0x64748b, accent: 0x38bdf8, label: 'HVAC-2' },
      ...climbStack(32, 18, 'negX'),
      { x: -28, y: 0, z: 20, w: 5.5, h: 8.5, d: 5.5, kind: 'silo', color: 0x475569, accent: 0xfbbf24 },
      { x: 28, y: 0, z: -20, w: 5.5, h: 8.5, d: 5.5, kind: 'silo', color: 0x475569, accent: 0xfbbf24 },

      // Rooftop neon signs, HVAC cover hideouts, L-pockets & explosive barrels
      ...hideShelter(-40, -24, 0x334155, 0xf97316),
      ...hideShelter(40, 24, 0x334155, 0x38bdf8),
      ...lPocket(-22, 32, 1, -1, 0x475569, 0xfbbf24),
      ...lPocket(22, -32, -1, 1, 0x475569, 0xfbbf24),
      { x: -42, y: 0, z: 0, w: 7.0, h: 4.5, d: 2.6, kind: 'neon_sign', color: 0x1e293b, accent: 0x38bdf8, label: 'SKY-A' },
      { x: 42, y: 0, z: 0, w: 7.0, h: 4.5, d: 2.6, kind: 'neon_sign', color: 0x1e293b, accent: 0xf97316, label: 'SKY-B' },
      { x: -16, y: 0, z: 14, w: 8.0, h: 1.4, d: 1.3, kind: 'barrier', color: 0x334155, accent: 0xfbbf24 },
      { x: 16, y: 0, z: -14, w: 8.0, h: 1.4, d: 1.3, kind: 'barrier', color: 0x334155, accent: 0xfbbf24 },
      hazardBarrel(-13, -13),
      hazardBarrel(13, 13),
      hazardBarrel(-18, -2),
      hazardBarrel(18, 2),
      hazardBarrel(0, -17),
      hazardBarrel(0, 17),
      { x: -34, y: 0, z: -34, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x334155, accent: 0xf97316 },
      { x: 34, y: 0, z: 34, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x475569, accent: 0xfbbf24 },
    ],
    [
      { x: 0, y: 3.0, z: 0 },
      { x: 0, y: 3.7, z: -32 },
      { x: 0, y: 3.7, z: 32 },
    ]
  ),

  factory_core: makeArenaBase(
    'factory_core',
    'Factory Core',
    'Fundición industrial de 2 plantas con pasarelas interconectadas, calderas y escondites',
    72,
    54,
    {
      skyTop: 0x1c1917,
      skyHorizon: 0x44403c,
      fogColor: 0x292524,
      fogDensity: 0.0062,
      groundColor: 0x32302f,
      groundAccent: 0xf59e0b,
      ambientSky: 0xfde68a,
      ambientGround: 0x1c1917,
      sunColor: 0xfef3c7,
      sunIntensity: 1.65,
      accentColor: '#f59e0b',
      indoor: true,
      surroundKind: 'industrial',
    },
    [
      // Central molten smelter core + circular catwalk ring
      { x: 0, y: 0, z: 0, w: 7.5, h: 9.2, d: 7.5, kind: 'silo', color: 0x78350f, accent: 0xf59e0b },
      { x: -18, y: 2.8, z: -18, w: 14, h: 0.5, d: 9, kind: 'platform', color: 0x44403c, accent: 0xf59e0b },
      { x: -18, y: 0, z: -9, w: 5.5, h: 3.3, d: 9, kind: 'ramp', color: 0x57534e, accent: 0xf59e0b, rampDir: 'negZ' },
      { x: 18, y: 2.8, z: 18, w: 14, h: 0.5, d: 9, kind: 'platform', color: 0x44403c, accent: 0xf59e0b },
      { x: 18, y: 0, z: 9, w: 5.5, h: 3.3, d: 9, kind: 'ramp', color: 0x57534e, accent: 0xf59e0b, rampDir: 'posZ' },

      // Elevated side galleries connecting front to back
      { x: -34, y: 2.8, z: 0, w: 7.5, h: 0.5, d: 22, kind: 'platform', color: 0x44403c, accent: 0xf59e0b },
      { x: -34, y: 0, z: -15.5, w: 5.0, h: 3.3, d: 9, kind: 'ramp', color: 0x57534e, rampDir: 'posZ' },
      { x: 34, y: 2.8, z: 0, w: 7.5, h: 0.5, d: 22, kind: 'platform', color: 0x44403c, accent: 0xf59e0b },
      { x: 34, y: 0, z: 15.5, w: 5.0, h: 3.3, d: 9, kind: 'ramp', color: 0x57534e, rampDir: 'negZ' },

      // Heavy machinery bays, furnace hiding rooms, L-corners & explosive fuel drums
      ...hideShelter(-44, -24, 0x44403c, 0xf59e0b),
      ...hideShelter(44, 24, 0x44403c, 0xf59e0b),
      ...lPocket(-16, 30, 1, -1, 0x57534e, 0xf59e0b),
      ...lPocket(16, -30, -1, 1, 0x57534e, 0xf59e0b),
      { x: -20, y: 0, z: 22, w: 10, h: 3.4, d: 4.0, kind: 'container', color: 0x44403c, accent: 0xf59e0b, label: 'TURBINE' },
      { x: 20, y: 0, z: -22, w: 10, h: 3.4, d: 4.0, kind: 'container', color: 0x44403c, accent: 0xf59e0b, label: 'FORGE-9' },
      { x: 0, y: 0, z: -32, w: 11, h: 1.5, d: 1.5, kind: 'barrier', color: 0x44403c, accent: 0xf59e0b },
      { x: 0, y: 0, z: 32, w: 11, h: 1.5, d: 1.5, kind: 'barrier', color: 0x44403c, accent: 0xf59e0b },
      hazardBarrel(-11, 10),
      hazardBarrel(11, -10),
      hazardBarrel(-12, -12),
      hazardBarrel(12, 12),
      hazardBarrel(-26, 2),
      hazardBarrel(26, -2),
      { x: -32, y: 0, z: 30, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x44403c, accent: 0xf59e0b },
      { x: 32, y: 0, z: -30, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x57534e, accent: 0xfacc15 },
    ],
    [
      { x: -18, y: 3.3, z: -18 },
      { x: 18, y: 3.3, z: 18 },
      { x: -34, y: 3.3, z: 0 },
      { x: 34, y: 3.3, z: 0 },
    ]
  ),

  snow_bunker: makeArenaBase(
    'snow_bunker',
    'Snow Bunker',
    'Fortaleza ártica con búnker subterráneo, torres de radar, trincheras y bosque nevado',
    72,
    54,
    {
      skyTop: 0x2563eb,
      skyHorizon: 0xdbeafe,
      fogColor: 0xcbe4fa,
      fogDensity: 0.0048,
      groundColor: 0xe2e8f0,
      groundAccent: 0x38bdf8,
      ambientSky: 0xe0f2fe,
      ambientGround: 0x64748b,
      sunColor: 0xffffff,
      sunIntensity: 1.65,
      accentColor: '#38bdf8',
      indoor: false,
      surroundKind: 'snow',
    },
    [
      // Central reinforced Command Bunker (enter underneath via east/west doors OR climb ramp onto roof)
      { x: 0, y: 3.0, z: 0, w: 16, h: 0.55, d: 13, kind: 'platform', color: 0x475569, accent: 0x38bdf8 },
      { x: -13, y: 0, z: 0, w: 10, h: 3.55, d: 6.0, kind: 'ramp', color: 0x64748b, accent: 0x38bdf8, rampDir: 'posX' },
      { x: 13, y: 0, z: 0, w: 10, h: 3.55, d: 6.0, kind: 'ramp', color: 0x64748b, accent: 0x38bdf8, rampDir: 'negX' },
      { x: 0, y: 0, z: -6.0, w: 13, h: 3.0, d: 1.2, kind: 'wall', color: 0x334155, accent: 0x38bdf8 },
      { x: 0, y: 0, z: 6.0, w: 13, h: 3.0, d: 1.2, kind: 'wall', color: 0x334155, accent: 0x38bdf8 },

      // Radar Towers & Research Pods
      { x: -28, y: 0, z: -26, w: 8.5, h: 3.2, d: 6.5, kind: 'container', color: 0x334155, accent: 0x38bdf8, label: 'ARCTIC' },
      ...climbStack(-34.5, -26, 'posX', 0x334155),
      { x: 28, y: 0, z: 26, w: 8.5, h: 3.2, d: 6.5, kind: 'container', color: 0x334155, accent: 0xf97316, label: 'OUTPOST' },
      ...climbStack(34.5, 26, 'negX', 0x334155),

      { x: -30, y: 0, z: 24, w: 5.5, h: 9.0, d: 5.5, kind: 'silo', color: 0x475569, accent: 0x38bdf8 },
      { x: 30, y: 0, z: -24, w: 5.5, h: 9.0, d: 5.5, kind: 'silo', color: 0x475569, accent: 0xf97316 },

      // Trenches, hidden arctic igloo shelters, L-pockets, pines & explosive barrels
      ...hideShelter(-44, 14, 0x475569, 0x38bdf8),
      ...hideShelter(44, -14, 0x475569, 0xf97316),
      ...lPocket(-16, -22, 1, 1, 0x475569, 0x38bdf8),
      ...lPocket(16, 22, -1, -1, 0x475569, 0xf97316),
      { x: -18, y: 0, z: 18, w: 9.0, h: 1.35, d: 1.6, kind: 'sandbag', color: 0x94a3b8 },
      { x: 18, y: 0, z: -18, w: 9.0, h: 1.35, d: 1.6, kind: 'sandbag', color: 0x94a3b8 },
      { x: 0, y: 0, z: -28, w: 6.0, h: 2.2, d: 4.5, kind: 'crate', color: 0x334155 },
      { x: 0, y: 0, z: 28, w: 6.0, h: 2.2, d: 4.5, kind: 'crate', color: 0x334155 },
      { x: -44, y: 0, z: -34, w: 2.0, h: 8.2, d: 2.0, kind: 'tree', color: 0x0f766e, accent: 0x451a03 },
      { x: 44, y: 0, z: 34, w: 2.0, h: 8.2, d: 2.0, kind: 'tree', color: 0x0f766e, accent: 0x451a03 },
      { x: -44, y: 0, z: 32, w: 2.0, h: 7.4, d: 2.0, kind: 'tree', color: 0x115e59, accent: 0x451a03 },
      { x: 44, y: 0, z: -32, w: 2.0, h: 7.4, d: 2.0, kind: 'tree', color: 0x115e59, accent: 0x451a03 },
      { x: -16, y: 0, z: -32, w: 2.0, h: 7.8, d: 2.0, kind: 'tree', color: 0x0f766e, accent: 0x451a03 },
      { x: 16, y: 0, z: 32, w: 2.0, h: 7.8, d: 2.0, kind: 'tree', color: 0x0f766e, accent: 0x451a03 },
      hazardBarrel(-11, -13),
      hazardBarrel(11, 13),
      hazardBarrel(-24, 4),
      hazardBarrel(24, -4),
      hazardBarrel(0, -18),
      hazardBarrel(0, 18),
      { x: -34, y: 0, z: -10, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x334155, accent: 0x38bdf8 },
      { x: 34, y: 0, z: 10, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x475569, accent: 0xe0f2fe },
    ],
    [
      { x: 0, y: 3.55, z: 0 },
      { x: -28, y: 3.2, z: -26 },
      { x: 28, y: 3.2, z: 26 },
    ]
  ),

  jungle_ruins: makeArenaBase(
    'jungle_ruins',
    'Jungle Ruins',
    'Gran pirámide escalonada con cámaras secretas, arcos de templo y selva densa',
    72,
    54,
    {
      skyTop: 0x14532d,
      skyHorizon: 0x86efac,
      fogColor: 0x3b6946,
      fogDensity: 0.0055,
      groundColor: 0x3f5a36,
      groundAccent: 0x84a98c,
      ambientSky: 0xa7f3d0,
      ambientGround: 0x2d3a24,
      sunColor: 0xfef08a,
      sunIntensity: 1.7,
      accentColor: '#22c55e',
      indoor: false,
      surroundKind: 'jungle',
    },
    [
      // Two-Tier Central Temple Pyramid (hollow lower sanctuary + high crown altar)
      { x: 0, y: 2.6, z: 0, w: 18, h: 0.55, d: 18, kind: 'platform', color: 0x57534e, accent: 0x22c55e },
      { x: 0, y: 0, z: -14, w: 6.5, h: 3.15, d: 10, kind: 'ramp', color: 0x78716c, rampDir: 'posZ' },
      { x: 0, y: 0, z: 14, w: 6.5, h: 3.15, d: 10, kind: 'ramp', color: 0x78716c, rampDir: 'negZ' },
      // Temple Upper Crown Altar
      { x: 0, y: 5.0, z: 0, w: 8, h: 0.5, d: 8, kind: 'platform', color: 0x78716c, accent: 0xfacc15 },
      { x: -6.5, y: 3.15, z: 0, w: 5, h: 2.35, d: 4, kind: 'ramp', color: 0x78716c, rampDir: 'posX' },

      // Ancient Stone Arches & Ruined Hideouts
      { x: -26, y: 0, z: 0, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0x57534e, accent: 0x16a34a },
      { x: 26, y: 0, z: 0, w: 3.0, h: 6.8, d: 11, kind: 'arch', color: 0x57534e, accent: 0x16a34a },
      { x: -24, y: 0, z: 22, w: 12, h: 2.8, d: 2.2, kind: 'wall', color: 0x6b705c, accent: 0x4d7c0f },
      { x: 24, y: 0, z: -22, w: 12, h: 2.8, d: 2.2, kind: 'wall', color: 0x6b705c, accent: 0x4d7c0f },
      { x: -24, y: 0, z: -24, w: 5.5, h: 7.5, d: 5.5, kind: 'silo', color: 0x57534e, accent: 0x22c55e },
      { x: 24, y: 0, z: 24, w: 5.5, h: 7.5, d: 5.5, kind: 'silo', color: 0x57534e, accent: 0x22c55e },

      // Jungle Canopy Trees, Stone Hideout Sanctuaries, L-pockets & Explosive Barrels
      ...hideShelter(-42, -14, 0x57534e, 0x22c55e),
      ...hideShelter(42, 14, 0x57534e, 0x22c55e),
      ...lPocket(-16, 16, 1, -1, 0x6b705c, 0x22c55e),
      ...lPocket(16, -16, -1, 1, 0x6b705c, 0x22c55e),
      { x: -42, y: 0, z: -30, w: 2.2, h: 8.8, d: 2.2, kind: 'tree', color: 0x15803d, accent: 0x713f12 },
      { x: 42, y: 0, z: 30, w: 2.2, h: 8.8, d: 2.2, kind: 'tree', color: 0x15803d, accent: 0x713f12 },
      { x: -40, y: 0, z: 28, w: 2.2, h: 7.8, d: 2.2, kind: 'tree', color: 0x166534, accent: 0x713f12 },
      { x: 40, y: 0, z: -28, w: 2.2, h: 7.8, d: 2.2, kind: 'tree', color: 0x166534, accent: 0x713f12 },
      { x: -14, y: 0, z: -26, w: 2.0, h: 7.2, d: 2.0, kind: 'tree', color: 0x166534, accent: 0x713f12 },
      { x: 14, y: 0, z: 26, w: 2.0, h: 7.2, d: 2.0, kind: 'tree', color: 0x166534, accent: 0x713f12 },
      { x: -42, y: 0, z: 0, w: 2.4, h: 1.7, d: 2.4, kind: 'crate', color: 0x78350f },
      { x: 42, y: 0, z: 0, w: 2.4, h: 1.7, d: 2.4, kind: 'crate', color: 0x78350f },
      hazardBarrel(-14, -4),
      hazardBarrel(14, 4),
      hazardBarrel(-26, -12),
      hazardBarrel(26, 12),
      hazardBarrel(0, -24),
      hazardBarrel(0, 24),
      { x: -30, y: 0, z: -30, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x57534e, accent: 0x22c55e },
      { x: 30, y: 0, z: 30, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x78716c, accent: 0xfacc15 },
    ],
    [
      { x: 0, y: 3.15, z: 0 },
      { x: 0, y: 5.5, z: 0 },
    ]
  ),

  neon_alley: makeArenaBase(
    'neon_alley',
    'Neon Alley',
    'Distrito cyberpunk vertical con terrazas neón, callejones ocultos y azoteas',
    66,
    50,
    {
      skyTop: 0x090514,
      skyHorizon: 0x2e1065,
      fogColor: 0x140d29,
      fogDensity: 0.0058,
      groundColor: 0x1b1f2b,
      groundAccent: 0xf43f5e,
      ambientSky: 0x818cf8,
      ambientGround: 0x0f172a,
      sunColor: 0xe879f9,
      sunIntensity: 1.5,
      accentColor: '#f43f5e',
      indoor: false,
      surroundKind: 'alley',
    },
    [
      // Neon Skydeck & Ramp
      { x: 0, y: 2.7, z: 0, w: 14, h: 0.5, d: 11, kind: 'platform', color: 0x1e293b, accent: 0xf43f5e },
      { x: -11.5, y: 0, z: 0, w: 9, h: 3.2, d: 5.5, kind: 'ramp', color: 0x334155, accent: 0xf43f5e, rampDir: 'posX' },
      { x: 11.5, y: 0, z: 0, w: 9, h: 3.2, d: 5.5, kind: 'ramp', color: 0x334155, accent: 0x06b6d4, rampDir: 'negX' },

      // Cyberpunk Tower Blocks & Side Balconies
      { x: -20, y: 0, z: -18, w: 8.5, h: 9.0, d: 8.5, kind: 'neon_sign', color: 0x1e293b, accent: 0xf43f5e },
      { x: 20, y: 0, z: 18, w: 8.5, h: 9.0, d: 8.5, kind: 'neon_sign', color: 0x1e293b, accent: 0x06b6d4 },
      { x: -26, y: 2.8, z: 22, w: 12, h: 0.5, d: 8, kind: 'platform', color: 0x1e293b, accent: 0x06b6d4 },
      { x: -26, y: 0, z: 13.5, w: 5, h: 3.3, d: 9, kind: 'ramp', color: 0x334155, rampDir: 'posZ' },
      { x: 26, y: 2.8, z: -22, w: 12, h: 0.5, d: 8, kind: 'platform', color: 0x1e293b, accent: 0xf43f5e },
      { x: 26, y: 0, z: -13.5, w: 5, h: 3.3, d: 9, kind: 'ramp', color: 0x334155, rampDir: 'negZ' },

      // Alley barriers, dark cyber booths, L-pockets & explosive barrels
      ...hideShelter(-38, -28, 0x1e293b, 0xf43f5e),
      ...hideShelter(38, 28, 0x1e293b, 0x06b6d4),
      ...lPocket(-12, -16, 1, 1, 0x1e293b, 0xf43f5e),
      ...lPocket(12, 16, -1, -1, 0x1e293b, 0x06b6d4),
      { x: -14, y: 0, z: 22, w: 10, h: 1.8, d: 1.8, kind: 'barrier', color: 0x334155, accent: 0x38bdf8 },
      { x: 14, y: 0, z: -22, w: 10, h: 1.8, d: 1.8, kind: 'barrier', color: 0x334155, accent: 0xf43f5e },
      hazardBarrel(0, -28),
      hazardBarrel(0, 28),
      hazardBarrel(-18, 6),
      hazardBarrel(18, -6),
      hazardBarrel(-6, 12),
      hazardBarrel(6, -12),
      ...climbStack(-42, -12, 'posX', 0x334155),
      ...climbStack(42, 12, 'negX', 0x334155),
      { x: -30, y: 0, z: 30, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x1e293b, accent: 0xf43f5e },
      { x: 30, y: 0, z: -30, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x334155, accent: 0x06b6d4 },
    ],
    [
      { x: 0, y: 3.2, z: 0 },
      { x: -26, y: 3.3, z: 22 },
      { x: 26, y: 3.3, z: -22 },
    ]
  ),

  reactor_vault: makeArenaBase(
    'reactor_vault',
    'Reactor Vault',
    'Cámara subterránea del reactor de fusión con doble nivel de pasarelas y cámaras laterales',
    72,
    54,
    {
      skyTop: 0x041214,
      skyHorizon: 0x0f2e2b,
      fogColor: 0x0a1e20,
      fogDensity: 0.0058,
      groundColor: 0x1a2433,
      groundAccent: 0x10b981,
      ambientSky: 0x6ee7b7,
      ambientGround: 0x0f172a,
      sunColor: 0xa7f3d0,
      sunIntensity: 1.65,
      accentColor: '#10b981',
      indoor: true,
      surroundKind: 'reactor',
    },
    [
      // Central Fusion Core
      { x: 0, y: 0, z: 0, w: 7.2, h: 9.5, d: 7.2, kind: 'silo', color: 0x0f172a, accent: 0x10b981 },
      // East & West Elevated Observation Catwalks
      { x: -19, y: 2.9, z: 0, w: 9.0, h: 0.5, d: 20, kind: 'platform', color: 0x334155, accent: 0x10b981 },
      { x: -19, y: 0, z: -15, w: 6.0, h: 3.4, d: 10, kind: 'ramp', color: 0x475569, accent: 0x10b981, rampDir: 'posZ' },
      { x: -19, y: 0, z: 15, w: 6.0, h: 3.4, d: 10, kind: 'ramp', color: 0x475569, accent: 0x10b981, rampDir: 'negZ' },

      { x: 19, y: 2.9, z: 0, w: 9.0, h: 0.5, d: 20, kind: 'platform', color: 0x334155, accent: 0x10b981 },
      { x: 19, y: 0, z: 15, w: 6.0, h: 3.4, d: 10, kind: 'ramp', color: 0x475569, accent: 0x10b981, rampDir: 'negZ' },
      { x: 19, y: 0, z: -15, w: 6.0, h: 3.4, d: 10, kind: 'ramp', color: 0x475569, accent: 0x10b981, rampDir: 'posZ' },

      // Coolant Chambers, Shield Bunkers, L-Pockets & Explosive Volatile Barrels
      ...hideShelter(-44, 0, 0x334155, 0x10b981),
      ...hideShelter(44, 0, 0x334155, 0x10b981),
      ...lPocket(-12, -32, 1, 1, 0x334155, 0x10b981),
      ...lPocket(12, 32, -1, -1, 0x334155, 0x10b981),
      { x: 0, y: 0, z: -28, w: 14, h: 2.4, d: 2.2, kind: 'barrier', color: 0x334155, accent: 0x10b981 },
      { x: 0, y: 0, z: 28, w: 14, h: 2.4, d: 2.2, kind: 'barrier', color: 0x334155, accent: 0x10b981 },
      { x: -38, y: 0, z: -24, w: 4.5, h: 8.0, d: 4.5, kind: 'silo', color: 0x334155, accent: 0x10b981 },
      { x: 38, y: 0, z: 24, w: 4.5, h: 8.0, d: 4.5, kind: 'silo', color: 0x334155, accent: 0x10b981 },
      { x: -38, y: 0, z: 24, w: 4.5, h: 8.0, d: 4.5, kind: 'silo', color: 0x334155, accent: 0x10b981 },
      { x: 38, y: 0, z: -24, w: 4.5, h: 8.0, d: 4.5, kind: 'silo', color: 0x334155, accent: 0x10b981 },
      hazardBarrel(-10, -12),
      hazardBarrel(10, 12),
      hazardBarrel(-10, 12),
      hazardBarrel(10, -12),
      hazardBarrel(-29, -15),
      hazardBarrel(29, 15),
      { x: -30, y: 0, z: 0, w: 3.2, h: 2.1, d: 2.8, kind: 'generator', color: 0x334155, accent: 0x10b981 },
      { x: 30, y: 0, z: 0, w: 1.4, h: 6.8, d: 1.4, kind: 'antenna', color: 0x475569, accent: 0x6ee7b7 },
    ],
    [
      { x: -19, y: 3.4, z: 0 },
      { x: 19, y: 3.4, z: 0 },
    ]
  ),
};

export const MAP_LIST: GameMapDef[] = Object.values(MAPS);

export function getMapDef(id: MapId): GameMapDef {
  return MAPS[id] ?? MAPS.cargo_dock;
}
