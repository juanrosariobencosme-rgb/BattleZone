import * as THREE from 'three';
import type { GameMapDef } from '../../shared/maps';
import type { SkinId } from '../../shared/types';
import { SKINS } from '../../shared/weapons';

export function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

export function makeBeveledBox(w: number, h: number, d: number, bevel = 0.008): THREE.ExtrudeGeometry {
  const shape = makeRoundedRectShape(w, h, bevel * 1.45);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

/**
 * Extrudes a 2D side silhouette [(forward, up), ...] centered on X = 0
 * where positive `forward` points toward -Z (barrel forward) and `up` points +Y.
 */
export function makeExtrudedSilhouette(
  pts: [number, number][],
  width: number,
  bevel = 0.004,
  holes?: [number, number][][]
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  if (holes) {
    for (const hPts of holes) {
      const hole = new THREE.Path();
      hole.moveTo(hPts[0][0], hPts[0][1]);
      for (let i = 1; i < hPts.length; i++) {
        hole.lineTo(hPts[i][0], hPts[i][1]);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const innerDepth = Math.max(0.004, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const cachedFabricTextures = new Map<string, THREE.CanvasTexture>();

export function getCamoFabricTexture(
  kind: 'desert' | 'woodland' | 'swat' | 'charcoal'
): THREE.CanvasTexture {
  const existing = cachedFabricTextures.get(`camo_${kind}`);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const palette =
    kind === 'desert'
      ? { base: '#c5b093', a: '#9e8264', b: '#78573b', c: '#d8c8b0' }
      : kind === 'woodland'
        ? { base: '#4a5d34', a: '#2e3b21', b: '#5c452d', c: '#1f2419' }
        : kind === 'swat'
          ? { base: '#3d4539', a: '#333b30', b: '#495244', c: '#272c24' }
          : { base: '#21262d', a: '#171b20', b: '#2b313a', c: '#111418' };

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, 256, 256);

  // Deterministic pseudo-random organic camo patches
  let seed = kind === 'desert' ? 17 : kind === 'woodland' ? 53 : 91;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (kind === 'desert' || kind === 'woodland') {
    const cols = [palette.a, palette.b, palette.c];
    for (let i = 0; i < 62; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.ellipse(
        rand() * 256,
        rand() * 256,
        12 + rand() * 32,
        7 + rand() * 18,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 2 === 0 ? palette.a : palette.b;
      ctx.fillRect(rand() * 220, rand() * 220, 24 + rand() * 34, 14 + rand() * 24);
    }
  }

  // Ripstop cloth crosshatch weave
  ctx.strokeStyle = 'rgba(0,0,0,0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedFabricTextures.set(`camo_${kind}`, tex);
  return tex;
}

export function getMolleVestTexture(baseColorHex: string): THREE.CanvasTexture {
  const key = `molle_${baseColorHex}`;
  const existing = cachedFabricTextures.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(baseColorHex);
  const dark = base.clone().multiplyScalar(0.68);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.14);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal PALS MOLLE webbing straps + vertical bar-tack stitches
  for (let y = 24; y < 236; y += 34) {
    ctx.fillStyle = `#${light.getHexString()}`;
    ctx.fillRect(0, y, 256, 18);
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(0, y + 18, 256, 4);
    for (let x = 16; x < 256; x += 36) {
      ctx.fillRect(x, y, 4, 18);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedFabricTextures.set(key, tex);
  return tex;
}

export function getKnitBeanieTexture(baseColorHex = '#4f5a3c'): THREE.CanvasTexture {
  const key = `knit_${baseColorHex}`;
  const existing = cachedFabricTextures.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(baseColorHex);
  const dark = base.clone().multiplyScalar(0.7);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.14);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = `#${light.getHexString()}`;
    ctx.fillRect(x + 3, 0, 2, 256);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  cachedFabricTextures.set(key, tex);
  return tex;
}

export function createLinearBumpTexture(kind: 'metal' | 'stipple' | 'concrete'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (kind === 'metal') {
    for (let y = 0; y < 256; y += 2) {
      const v = 115 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
  } else if (kind === 'stipple') {
    for (let y = 0; y < 256; y += 6) {
      for (let x = 0; x < 256; x += 6) {
        const v = (x + y) % 12 === 0 ? 185 : 90;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
    }
  } else {
    for (let i = 0; i < 2400; i++) {
      const v = 90 + Math.floor(Math.random() * 80);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createSkyTexture(theme: GameMapDef['theme']): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const top = new THREE.Color(theme.skyTop);
  const hor = new THREE.Color(theme.skyHorizon);
  const mid = top.clone().lerp(hor, 0.55);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, `#${top.getHexString()}`);
  grad.addColorStop(0.32, `#${mid.getHexString()}`);
  grad.addColorStop(0.54, `#${hor.getHexString()}`);
  grad.addColorStop(0.62, `#${hor.clone().lerp(new THREE.Color(0x0f172a), 0.35).getHexString()}`);
  grad.addColorStop(1, `#${top.clone().multiplyScalar(0.4).getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const isNight = top.r + top.g + top.b < 0.55;
  let seed = Math.round((top.r * 100 + hor.g * 200 + hor.b * 300) * 1000) || 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (isNight) {
    for (let i = 0; i < 320; i++) {
      const a = 0.25 + rand() * 0.7;
      const sz = rand() > 0.88 ? 2.2 : 1.2;
      ctx.fillStyle = `rgba(226, 240, 255, ${a.toFixed(2)})`;
      ctx.fillRect(rand() * 1024, rand() * 240, sz, sz);
    }
    // Subtle aurora / cyber horizon glow band
    const aur = ctx.createLinearGradient(0, 180, 0, 275);
    aur.addColorStop(0, 'rgba(34, 211, 238, 0)');
    aur.addColorStop(0.5, 'rgba(34, 211, 238, 0.14)');
    aur.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = aur;
    ctx.fillRect(0, 180, 1024, 95);
  } else {
    // Layered atmospheric clouds with warm undersides
    for (let i = 0; i < 42; i++) {
      const cx = rand() * 1024;
      const cy = 70 + rand() * 155;
      const rx = 55 + rand() * 95;
      const ry = 10 + rand() * 18;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 242, 220, 0.08)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy + 5, rx * 0.85, ry * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun / Moon atmospheric corona
  const sunX = 740;
  const sunY = 205;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 130);
  sunGrad.addColorStop(0, isNight ? 'rgba(224, 242, 254, 0.92)' : 'rgba(255, 252, 236, 0.98)');
  sunGrad.addColorStop(0.22, isNight ? 'rgba(125, 211, 252, 0.35)' : 'rgba(255, 225, 165, 0.45)');
  sunGrad.addColorStop(0.6, isNight ? 'rgba(56, 189, 248, 0.08)' : 'rgba(251, 146, 60, 0.12)');
  sunGrad.addColorStop(1, 'rgba(255, 220, 160, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();

  // Distant mountain / skyline silhouette right along the horizon line (y ~ 266)
  ctx.fillStyle = `#${hor.clone().multiplyScalar(0.52).getHexString()}`;
  ctx.beginPath();
  ctx.moveTo(0, 290);
  for (let x = 0; x <= 1024; x += 24) {
    const ridge = Math.sin(x * 0.015) * 14 + Math.cos(x * 0.041) * 9 + rand() * 8;
    ctx.lineTo(x, 268 - Math.abs(ridge));
  }
  ctx.lineTo(1024, 290);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorTexture(
  baseHex: number,
  accentHex: number,
  kind: GameMapDef['theme']['surroundKind'],
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(baseHex);
  const accent = new THREE.Color(accentHex);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle tile-to-tile tonal variation for realistic modular ground slabs
  const tile = kind === 'grid' || kind === 'reactor' ? 128 : 256;
  for (let ty = 0; ty < 1024; ty += tile) {
    for (let tx = 0; tx < 1024; tx += tile) {
      const shade = ((tx * 13 + ty * 7) % 5) * 0.018 - 0.035;
      ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade.toFixed(3)})` : `rgba(0,0,0,${Math.abs(shade).toFixed(3)})`;
      ctx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
    }
  }

  // Beveled slab seams
  ctx.strokeStyle =
    kind === 'grid' || kind === 'reactor' ? `#${accent.getHexString()}` : 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = kind === 'grid' ? 5 : 4;
  for (let i = 0; i <= 1024; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Subtle highlight bevel beside each seam
  ctx.strokeStyle =
    kind === 'grid' || kind === 'reactor' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 1024; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i + 4, 0);
    ctx.lineTo(i + 4, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 4);
    ctx.lineTo(1024, i + 4);
    ctx.stroke();
  }

  // Corner anchor rivets on slabs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  for (let ty = 0; ty < 1024; ty += tile) {
    for (let tx = 0; tx < 1024; tx += tile) {
      for (const [ox, oy] of [[14, 14], [tile - 14, 14], [14, tile - 14], [tile - 14, tile - 14]]) {
        ctx.beginPath();
        ctx.arc(tx + ox, ty + oy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Weathering micro-grain
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.075)';
    ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 3);
  }

  if (kind === 'harbor' || kind === 'industrial' || kind === 'tunnel') {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.fillRect(496, 0, 32, 1024);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    for (let y = 0; y < 1024; y += 64) {
      ctx.fillRect(496, y, 32, 20);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 22);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBarrelHazardTexture(
  baseHex: number,
  accentHex: number,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.58);
  const accent = new THREE.Color(accentHex);

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, `#${dark.getHexString()}`);
  bgGrad.addColorStop(0.2, `#${base.getHexString()}`);
  bgGrad.addColorStop(0.82, `#${base.getHexString()}`);
  bgGrad.addColorStop(1, `#${dark.getHexString()}`);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical brushed-steel ribs
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, 8, 512);
  }

  // Center yellow/black chevron hazard stripe band
  ctx.fillStyle = `#${accent.getHexString()}`;
  ctx.fillRect(0, 196, 512, 120);
  ctx.fillStyle = '#111827';
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 196);
    ctx.lineTo(x + 32, 196);
    ctx.lineTo(x + 88, 316);
    ctx.lineTo(x + 56, 316);
    ctx.closePath();
    ctx.fill();
  }

  // Flammable warning diamond emblems
  for (const cx of [128, 384]) {
    ctx.save();
    ctx.translate(cx, 256);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-34, -34, 68, 68);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.strokeRect(-30, -30, 60, 60);
    ctx.restore();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx, 232);
    ctx.quadraticCurveTo(cx + 18, 255, cx + 10, 274);
    ctx.quadraticCurveTo(cx, 280, cx - 10, 274);
    ctx.quadraticCurveTo(cx - 18, 255, cx, 232);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, 264, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scuff / grime speckles
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createRampTexture(baseHex: number, accentHex: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = `#${new THREE.Color(baseHex).getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  for (let y = 0; y < 256; y += 18) {
    ctx.fillRect(0, y, 256, 6);
  }
  ctx.fillStyle = `#${new THREE.Color(accentHex).getHexString()}`;
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(240, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContainerTexture(
  colorHex: number,
  accentHex: number,
  label: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(colorHex);
  const dark = base.clone().multiplyScalar(0.66);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.18);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 512, 256);

  for (let x = 24; x < 488; x += 22) {
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(x, 16, 8, 224);
    ctx.fillStyle = `#${light.getHexString()}`;
    ctx.fillRect(x + 8, 16, 5, 224);
  }

  ctx.fillStyle = `#${dark.getHexString()}`;
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 238, 512, 18);
  ctx.fillRect(0, 0, 20, 256);
  ctx.fillRect(492, 0, 20, 256);

  const accent = new THREE.Color(accentHex);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.fillRect(46, 52, 185, 54);
  ctx.fillStyle = `#${accent.getHexString()}`;
  ctx.font = 'bold 28px monospace';
  ctx.fillText(label, 60, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCrateTexture(colorHex: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const base = new THREE.Color(colorHex);
  const dark = base.clone().multiplyScalar(0.65);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = `#${dark.getHexString()}`;
  ctx.lineWidth = 4;
  for (let y = 32; y < 256; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 234, 234);

  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(234, 234);
  ctx.moveTo(234, 22);
  ctx.lineTo(22, 234);
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  [
    [14, 14],
    [242, 14],
    [14, 242],
    [242, 242],
  ].forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSkinTexture(skinId: SkinId, maxAniso: number): THREE.CanvasTexture {
  const skin = SKINS[skinId];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, 256, 256);

  if (skin.pattern === 'stripes') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 12;
    for (let i = -256; i < 512; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
  } else if (skin.pattern === 'camo') {
    const blobs = [skin.secondaryColor, skin.accentColor, '#1f2937'];
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = blobs[i % blobs.length];
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * 256,
        Math.random() * 256,
        18 + Math.random() * 34,
        12 + Math.random() * 24,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (skin.pattern === 'hex') {
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 3;
    for (let y = 0; y < 256; y += 18) {
      for (let x = 0; x < 256; x += 22) {
        ctx.strokeRect(x + ((y / 18) % 2) * 11, y, 15, 13);
      }
    }
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 114, 256, 16);
  } else if (skin.pattern === 'gold') {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#fbbf24');
    grad.addColorStop(0.5, '#fef08a');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
