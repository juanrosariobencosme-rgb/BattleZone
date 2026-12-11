import * as THREE from 'three';
import type { OperatorAppearance, PlayerSnapshot, SkinId, Team, WeaponId } from '../../shared/types';
import {
  getCamoFabricTexture,
  getKnitBeanieTexture,
  getMolleVestTexture,
  makeBeveledBox,
} from './ProceduralTextures';
import { createBlenderWeaponMesh, type WeaponMaterialsCache } from './WeaponModels';

export interface OperatorRig {
  group: THREE.Group;
  upperBody: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torsoMat: THREE.MeshPhysicalMaterial;
  heldWeaponAnchor: THREE.Group;
  heldWeaponId: WeaponId;
  heldSkinId: SkinId;
  appearanceKey: string;
  headGroup: THREE.Group;
  hitMeshes: THREE.Object3D[];
  nameSprite: THREE.Sprite;
  hpBarCanvas: HTMLCanvasElement;
  hpBarCtx: CanvasRenderingContext2D;
  hpBarTex: THREE.CanvasTexture;
  lastDrawnHp: number;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  team: Team;
  name: string;
  alive: boolean;
  crouching: boolean;
  sliding: boolean;
  sprinting: boolean;
  hitFlashTimer: number;
  shootAnimTimer: number;
  walkPhase: number;
}

export function getAppearanceKey(app?: OperatorAppearance, team: Team = 'A'): string {
  const a: OperatorAppearance = app ?? {
    outfit: 'swat',
    helmet: 'tactical',
    visor: 'none',
    armor: 'specops',
    backpack: 'assault',
    meleeStyle: 'tactical',
    armorColor: team === 'A' ? '#4b5542' : '#3d4539',
    glowColor: team === 'A' ? '#22d3ee' : '#fb923c',
  };
  return `${a.outfit ?? 'swat'}|${a.helmet}|${a.visor}|${a.armor}|${a.backpack}|${a.meleeStyle ?? 'tactical'}|${a.scarfColor ?? ''}|${a.armorColor}|${a.glowColor}|${a.armorPattern ?? 'solid'}|${a.operatorMark ?? 'none'}`;
}

export function drawOperatorNameSprite(
  ctx: CanvasRenderingContext2D,
  name: string,
  hp: number,
  team: Team
) {
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
  ctx.fillRect(28, 6, 200, 48);
  ctx.strokeStyle = team === 'A' ? '#22d3ee' : '#fb923c';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 6, 200, 48);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.slice(0, 14), 128, 28);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(42, 36, 172, 10);
  const pct = Math.max(0, Math.min(1, hp / 100));
  ctx.fillStyle = team === 'A' ? '#22d3ee' : '#f97316';
  ctx.fillRect(42, 36, 172 * pct, 10);
}

export function createBlenderOperatorRig(
  player: PlayerSnapshot,
  opts: {
    scene: THREE.Scene;
    castShadows: boolean;
    addToScene?: boolean;
    weaponMats?: WeaponMaterialsCache;
  }
): OperatorRig {
  const grp = new THREE.Group();
  const isAlpha = player.team === 'A';
  const app: OperatorAppearance = player.appearance ?? {
    outfit: 'swat',
    helmet: 'tactical',
    visor: 'none',
    armor: 'specops',
    backpack: 'assault',
    meleeStyle: 'tactical',
    armorColor: isAlpha ? '#4b5542' : '#3d4539',
    glowColor: isAlpha ? '#22d3ee' : '#fb923c',
  };
  const outfit = app.outfit ?? 'swat';
  const cast = opts.castShadows;
  const teamAccentHex = isAlpha ? 0x22d3ee : 0xfb923c;

  // Choose realistic fabric textures matching Desert Soldier, Heavy SWAT, Mercenary, or Cyber
  const shirtTex =
    outfit === 'desert'
      ? getCamoFabricTexture('desert')
      : outfit === 'swat' || outfit === 'mercenary'
        ? getCamoFabricTexture('charcoal')
        : undefined;

  const pantsTex =
    outfit === 'desert'
      ? getCamoFabricTexture('desert')
      : outfit === 'mercenary'
        ? getCamoFabricTexture('woodland')
        : outfit === 'swat'
          ? getCamoFabricTexture('swat')
          : undefined;

  const vestHex = app.armorColor || (outfit === 'mercenary' ? '#1e293b' : '#4b5542');
  const vestTex = getMolleVestTexture(vestHex);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdca584,
    roughness: 0.62,
    metalness: 0.04,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtTex ? 0xffffff : 0x1e293b,
    map: shirtTex ?? null,
    roughness: 0.82,
    metalness: 0.06,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsTex ? 0xffffff : 0x1f2937,
    map: pantsTex ?? null,
    roughness: 0.85,
    metalness: 0.06,
  });
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: outfit === 'cyber' ? app.armorColor : 0xffffff,
    map: outfit === 'cyber' ? null : vestTex,
    roughness: outfit === 'cyber' ? 0.32 : 0.68,
    metalness: outfit === 'cyber' ? 0.55 : 0.14,
    clearcoat: outfit === 'cyber' ? 0.38 : 0.08,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: outfit === 'mercenary' ? 0x181c22 : new THREE.Color(vestHex).multiplyScalar(0.9).getHex(),
    roughness: 0.78,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: outfit === 'desert' ? 0x2c221b : 0x11151b,
    roughness: 0.58,
    metalness: 0.18,
  });
  const kneePadMat = new THREE.MeshStandardMaterial({
    color: outfit === 'desert' ? 0x4b4234 : 0x181c22,
    roughness: 0.52,
    metalness: 0.22,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.84,
  });
  const tanStrapMat = new THREE.MeshStandardMaterial({
    color: 0x856d47,
    roughness: 0.75,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: app.glowColor,
    emissive: app.glowColor,
    emissiveIntensity: 1.0,
    roughness: 0.08,
    metalness: 0.28,
    clearcoat: 1,
  });
  const teamBadgeMat = new THREE.MeshStandardMaterial({
    color: teamAccentHex,
    emissive: teamAccentHex,
    emissiveIntensity: 1.1,
  });

  // 1. Realistic Articulated Tactical Cargo Pants, Drop Holster, Knee Pads & Laced Boots
  const buildLeg = (xOff: number) => {
    const lg = new THREE.Group();
    lg.position.set(xOff, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.26, 6, 12), pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = cast;

    // Side thigh cargo pocket
    const cargoPocket = new THREE.Mesh(makeBeveledBox(0.06, 0.16, 0.14, 0.015), pantsMat);
    cargoPocket.position.set(xOff < 0 ? -0.095 : 0.095, -0.2, 0.01);

    // Drop-leg tactical holster & straps on right thigh (or thigh strap on mercenary)
    if (xOff > 0) {
      const holster = new THREE.Mesh(makeBeveledBox(0.065, 0.17, 0.11, 0.015), bootMat);
      holster.position.set(0.105, -0.16, -0.01);
      lg.add(holster);
      for (const sy of [-0.12, -0.22]) {
        const strap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12),
          outfit === 'mercenary' ? tanStrapMat : bootMat
        );
        strap.position.y = sy;
        lg.add(strap);
      }
    }

    // Sculpted tactical knee pad + strap
    const kneePad = new THREE.Mesh(makeBeveledBox(0.14, 0.135, 0.095, 0.028), kneePadMat);
    kneePad.position.set(0, -0.35, -0.075);
    const kneeStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.04, 12), bootMat);
    kneeStrap.position.y = -0.35;

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.096, 0.24, 6, 12), pantsMat);
    shin.position.y = -0.5;
    shin.castShadow = cast;

    // Laced Combat Boot + Ankle Collar + Treaded Sole
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.17, 12), bootMat);
    bootShaft.position.set(0, -0.63, 0);
    const bootFoot = new THREE.Mesh(makeBeveledBox(0.175, 0.13, 0.285, 0.036), bootMat);
    bootFoot.position.set(0, -0.71, -0.045);
    const sole = new THREE.Mesh(makeBeveledBox(0.184, 0.036, 0.298, 0.014), kneePadMat);
    sole.position.set(0, -0.765, -0.045);

    lg.add(thigh, cargoPocket, kneePad, kneeStrap, shin, bootShaft, bootFoot, sole);
    return { lg, thigh, shin };
  };

  const L = buildLeg(-0.16);
  const R = buildLeg(0.16);

  // 2. Upper Body: Combat Shirt + MOLLE Plate Carrier + Mag Pouches + Duty Belt + Optional Scarf
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.86, 0);

  const torsoCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.34, 8, 12), shirtMat);
  torsoCore.scale.set(1.16, 1, 0.76);
  torsoCore.position.set(0, 0.29, 0);
  torsoCore.castShadow = cast;

  // Shirt Collar + Neck
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 0.1, 12), shirtMat);
  collar.position.set(0, 0.56, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.094, 0.14, 12), skinMat);
  neck.position.set(0, 0.62, 0);
  upperBody.add(torsoCore, collar, neck);

  // Tactical Utility Belt + Fastex Buckle + Side Pouches
  const belt = new THREE.Mesh(makeBeveledBox(0.47, 0.088, 0.35, 0.02), bootMat);
  belt.position.set(0, 0.055, 0);
  const buckle = new THREE.Mesh(makeBeveledBox(0.095, 0.07, 0.038, 0.008), metalTrimMat);
  buckle.position.set(0, 0.055, -0.18);
  upperBody.add(belt, buckle);
  for (const bx of [-0.18, 0.18]) {
    const bp = new THREE.Mesh(makeBeveledBox(0.075, 0.095, 0.085, 0.012), pouchMat);
    bp.position.set(bx, 0.055, -0.12);
    upperBody.add(bp);
  }

  // Plate Carrier Rig ('recon' | 'specops' | 'exo')
  const chestW = app.armor === 'exo' ? 0.5 : app.armor === 'specops' ? 0.44 : 0.39;
  const chestD = app.armor === 'exo' ? 0.39 : app.armor === 'specops' ? 0.35 : 0.31;
  const chestPlate = new THREE.Mesh(makeBeveledBox(chestW, 0.39, chestD, 0.045), armorMat);
  chestPlate.position.set(0, 0.33, 0);
  chestPlate.castShadow = cast;
  upperBody.add(chestPlate);

  // Shoulder Plate Carrier Straps + Fastex Buckles (like Desert & Mercenary screenshots!)
  for (const sx of [-0.14, 0.14]) {
    const strap = new THREE.Mesh(makeBeveledBox(0.075, 0.12, 0.24, 0.015), pouchMat);
    strap.position.set(sx, 0.53, 0);
    const clip = new THREE.Mesh(makeBeveledBox(0.055, 0.055, 0.04, 0.008), metalTrimMat);
    clip.position.set(sx, 0.46, -chestD / 2 - 0.006);
    upperBody.add(strap, clip);
  }

  // Front MOLLE Magazine Pouches (3–4 sculpted pouches with flaps)
  const pouchCount = app.armor === 'recon' ? 3 : 4;
  for (let i = 0; i < pouchCount; i++) {
    const px = (i - (pouchCount - 1) / 2) * 0.095;
    const pouch = new THREE.Mesh(makeBeveledBox(0.078, 0.135, 0.065, 0.012), pouchMat);
    pouch.position.set(px, 0.21, -chestD / 2 - 0.022);
    const flap = new THREE.Mesh(makeBeveledBox(0.08, 0.048, 0.068, 0.01), armorMat);
    flap.position.set(px, 0.26, -chestD / 2 - 0.024);
    upperBody.add(pouch, flap);
  }

  // Team IFF Arm/Chest Patch (subtle tactical tag so Alpha/Omega reads clearly)
  const iffPatch = new THREE.Mesh(makeBeveledBox(0.11, 0.036, 0.025, 0.006), teamBadgeMat);
  iffPatch.position.set(0.13, 0.43, -chestD / 2 - 0.012);
  upperBody.add(iffPatch);

  if (app.armor === 'exo') {
    const exoCollar = new THREE.Mesh(makeBeveledBox(0.42, 0.11, 0.36, 0.035), metalTrimMat);
    exoCollar.position.set(0, 0.54, 0.02);
    const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 8, 18), visorMat);
    arcRing.position.set(0, 0.39, -chestD / 2 - 0.01);
    upperBody.add(exoCollar, arcRing);
  }

  // Dramatic Red Tactical Scarf / Shemagh (matching personaje_638c8d50!)
  if (outfit === 'mercenary' || app.scarfColor) {
    const scarfMat = new THREE.MeshStandardMaterial({
      color: app.scarfColor || '#991b1b',
      roughness: 0.86,
      metalness: 0.04,
    });
    const wrap1 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.055, 10, 18), scarfMat);
    wrap1.rotation.x = Math.PI / 2 + 0.12;
    wrap1.position.set(0, 0.58, -0.02);
    const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.048, 10, 18), scarfMat);
    wrap2.rotation.x = Math.PI / 2 - 0.1;
    wrap2.position.set(0.01, 0.53, -0.01);
    const tail = new THREE.Mesh(makeBeveledBox(0.15, 0.34, 0.06, 0.02), scarfMat);
    tail.position.set(0.06, 0.38, 0.17);
    tail.rotation.set(0.22, 0, -0.18);
    upperBody.add(wrap1, wrap2, tail);
  }

  // 3. Backpack Options ('assault' | 'thruster' | 'blades' | 'none')
  if (app.backpack === 'assault') {
    const pack = new THREE.Mesh(makeBeveledBox(0.3, 0.35, 0.15, 0.04), pouchMat);
    pack.position.set(0, 0.32, 0.22);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 12), armorMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.51, 0.22);
    const radio = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.28, 6), metalTrimMat);
    radio.position.set(-0.12, 0.61, 0.23);
    upperBody.add(pack, roll, radio);
  } else if (app.backpack === 'thruster') {
    const jetHousing = new THREE.Mesh(makeBeveledBox(0.35, 0.32, 0.14, 0.04), armorMat);
    jetHousing.position.set(0, 0.34, 0.22);
    upperBody.add(jetHousing);
    for (const sx of [-0.11, 0.11]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.07, 0.15, 12), metalTrimMat);
      nozzle.position.set(sx, 0.16, 0.24);
      nozzle.rotation.x = 0.25;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 10), visorMat);
      flame.rotation.x = Math.PI + 0.25;
      flame.position.set(sx, 0.06, 0.27);
      upperBody.add(nozzle, flame);
    }
  } else if (app.backpack === 'blades') {
    for (const dir of [-1, 1]) {
      const scabbard = new THREE.Mesh(makeBeveledBox(0.036, 0.74, 0.052, 0.008), bootMat);
      scabbard.position.set(0, 0.36, 0.21);
      scabbard.rotation.z = dir * 0.56;
      const hilt = new THREE.Mesh(makeBeveledBox(0.026, 0.15, 0.026, 0.006), visorMat);
      hilt.position.set(-dir * 0.23, 0.7, 0.21);
      hilt.rotation.z = dir * 0.56;
      upperBody.add(scabbard, hilt);
    }
  }

  // 4. Muscular Rolled-Sleeve Arms + Wristwatch + Armored Tactical Gloves
  const buildArm = (side: -1 | 1) => {
    const ag = new THREE.Group();
    ag.position.set(side * (app.armor === 'exo' ? 0.36 : 0.32), 0.45, 0);
    // Upper sleeve (rolled-up fabric)
    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.18, 6, 10), shirtMat);
    upperSleeve.position.set(0, -0.09, -0.02);
    upperSleeve.rotation.x = 0.35;
    // Rolled fabric cuff ring
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.02, 8, 14), shirtMat);
    cuff.rotation.x = Math.PI / 2 + 0.35;
    cuff.position.set(0, -0.17, -0.055);
    // Muscular exposed skin forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.22, 10), skinMat);
    forearm.position.set(0, -0.25, -0.14);
    forearm.rotation.x = 0.85;
    // Wristwatch on left arm (like Desert Soldier 224024!)
    if (side === -1) {
      const watchStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.026, 12), bootMat);
      watchStrap.position.set(0, -0.31, -0.21);
      watchStrap.rotation.x = 0.85;
      ag.add(watchStrap);
    }
    // Tactical black glove + knuckle shell
    const glove = new THREE.Mesh(makeBeveledBox(0.092, 0.086, 0.11, 0.018), bootMat);
    glove.position.set(0, -0.35, -0.26);
    glove.rotation.x = 0.85;

    ag.add(upperSleeve, cuff, forearm, glove);
    return ag;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 5. Realistic Sculpted Human Head + Headgear + Optional Balaclava / Sunglasses / NVGs
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.77, 0);

  const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.182, 18, 16), skinMat);
  headBase.scale.set(0.92, 1.08, 0.98);
  headBase.castShadow = cast;
  headGroup.add(headBase);

  // Sculpted human jaw, nose bridge, brow & eyes (for realistic soldier look!)
  const nose = new THREE.Mesh(makeBeveledBox(0.032, 0.055, 0.042, 0.01), skinMat);
  nose.position.set(0, -0.01, -0.172);
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), skinMat);
  earL.scale.set(0.45, 1, 0.7);
  earL.position.set(-0.17, -0.01, 0.01);
  const earR = earL.clone();
  earR.position.x = 0.17;
  headGroup.add(nose, earL, earR);

  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
  for (const ex of [-0.058, 0.058]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), eyeWhiteMat);
    sclera.position.set(ex, 0.024, -0.155);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), pupilMat);
    pupil.position.set(ex, 0.024, -0.168);
    headGroup.add(sclera, pupil);
  }

  // Headgear Styles ('tactical' | 'beanie' | 'cap' | 'visor' | 'hood' | 'juggernaut')
  if (app.helmet === 'beanie') {
    // Knit Beanie (Desert Soldier 224024!)
    const knitMat = new THREE.MeshStandardMaterial({
      map: getKnitBeanieTexture('#4d573a'),
      roughness: 0.92,
      metalness: 0.02,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.194, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      knitMat
    );
    dome.position.y = 0.03;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.034, 8, 20), knitMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.05;
    headGroup.add(dome, cuff);
  } else if (app.helmet === 'cap') {
    // Black Tactical Cap + Comms Headset + Blonde Hair Tufts (Mercenary personaje_638c8d50!)
    const capMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xd9b578, roughness: 0.85 });
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.192, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat
    );
    capDome.position.y = 0.038;
    const brim = new THREE.Mesh(makeBeveledBox(0.22, 0.018, 0.16, 0.006), capMat);
    brim.position.set(0, 0.068, -0.17);
    brim.rotation.x = 0.14;
    // Blonde hair tufts under cap
    const hair = new THREE.Mesh(makeBeveledBox(0.28, 0.08, 0.24, 0.03), hairMat);
    hair.position.set(0, 0.035, 0.03);
    // Olive Comms Headset + Boom Mic
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.014, 8, 18, Math.PI), bootMat);
    headband.rotation.y = Math.PI / 2;
    headband.position.y = 0.04;
    for (const cx of [-0.185, 0.185]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.044, 12), pouchMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(cx, 0, 0.01);
      headGroup.add(cup);
    }
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6), metalTrimMat);
    mic.rotation.z = Math.PI / 2;
    mic.rotation.y = 0.55;
    mic.position.set(-0.11, -0.065, -0.13);
    headGroup.add(capDome, brim, hair, headband, mic);
  } else if (app.helmet === 'tactical') {
    // Olive SWAT PASGT Helmet + NVG Shroud + Black Lower Face Balaclava (224107!)
    const helmetMat = new THREE.MeshStandardMaterial({
      color: outfit === 'desert' ? 0x8b7d62 : 0x4b5542,
      roughness: 0.55,
      metalness: 0.15,
    });
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.214, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    shell.position.y = 0.032;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 8, 20), helmetMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.038;
    const shroud = new THREE.Mesh(makeBeveledBox(0.055, 0.065, 0.028, 0.005), bootMat);
    shroud.position.set(0, 0.095, -0.2);
    // Black lower balaclava exposing only the upper eyes!
    const balaclava = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.15, 0.16, 16), bootMat);
    balaclava.position.set(0, -0.09, -0.01);
    headGroup.add(shell, rim, shroud, balaclava);
  } else if (app.helmet === 'visor') {
    const dome = new THREE.Mesh(makeBeveledBox(0.35, 0.36, 0.4, 0.09), armorMat);
    const fin = new THREE.Mesh(makeBeveledBox(0.055, 0.095, 0.32, 0.018), visorMat);
    fin.position.set(0, 0.19, 0.02);
    headGroup.add(dome, fin);
  } else if (app.helmet === 'hood') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.44, 12), armorMat);
    hood.position.set(0, 0.08, 0.04);
    hood.rotation.x = -0.18;
    const mask = new THREE.Mesh(makeBeveledBox(0.22, 0.14, 0.18, 0.035), bootMat);
    mask.position.set(0, -0.08, -0.1);
    headGroup.add(hood, mask);
  } else {
    // Juggernaut heavy faceplate
    const brow = new THREE.Mesh(makeBeveledBox(0.4, 0.15, 0.42, 0.045), armorMat);
    brow.position.set(0, 0.12, -0.01);
    const mandible = new THREE.Mesh(makeBeveledBox(0.34, 0.15, 0.28, 0.038), metalTrimMat);
    mandible.position.set(0, -0.09, -0.085);
    headGroup.add(brow, mandible);
  }

  // Visor / Eyewear Styles ('none' | 'sunglasses' | 'cyan' | 'nvg' | 'cyber' | 'tactical')
  let visorHitMesh: THREE.Object3D = headBase;
  if (app.visor === 'sunglasses') {
    const shadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.65,
      clearcoat: 1,
    });
    const frame = new THREE.Mesh(makeBeveledBox(0.24, 0.018, 0.04, 0.004), bootMat);
    frame.position.set(0, 0.038, -0.175);
    const lensL = new THREE.Mesh(makeBeveledBox(0.088, 0.052, 0.02, 0.008), shadeMat);
    lensL.position.set(-0.056, 0.026, -0.182);
    const lensR = lensL.clone();
    lensR.position.x = 0.056;
    headGroup.add(frame, lensL, lensR);
    visorHitMesh = lensL;
  } else if (app.visor === 'nvg') {
    const mount = new THREE.Mesh(makeBeveledBox(0.16, 0.045, 0.075, 0.01), metalTrimMat);
    mount.position.set(0, 0.08, -0.21);
    headGroup.add(mount);
    for (const nx of [-0.085, -0.03, 0.03, 0.085]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.1, 10), bootMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(nx, 0.05, -0.255);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), visorMat);
      lens.rotation.y = Math.PI;
      lens.position.set(nx, 0.05, -0.308);
      headGroup.add(tube, lens);
      visorHitMesh = lens;
    }
  } else if (app.visor === 'cyber') {
    const slit = new THREE.Mesh(makeBeveledBox(0.32, 0.055, 0.14, 0.014), visorMat);
    slit.position.set(0, 0.025, -0.155);
    headGroup.add(slit);
    visorHitMesh = slit;
  } else if (app.visor === 'cyan' || app.visor === 'tactical') {
    const visorShield = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.195,
        0.195,
        app.visor === 'tactical' ? 0.065 : 0.1,
        18,
        1,
        false,
        Math.PI * 0.68,
        Math.PI * 0.64
      ),
      visorMat
    );
    visorShield.position.set(0, 0.025, -0.015);
    headGroup.add(visorShield);
    visorHitMesh = visorShield;
  }

  // Held 3D Blender-grade weapon
  const heldWeaponAnchor = new THREE.Group();
  heldWeaponAnchor.position.set(0.27, 0.22, -0.28);
  const weaponMesh = createBlenderWeaponMesh(
    player.weaponId,
    0.88,
    opts.weaponMats,
    app.meleeStyle ?? 'tactical'
  );
  heldWeaponAnchor.add(weaponMesh);

  upperBody.add(leftArm, rightArm, headGroup, heldWeaponAnchor);

  // Floating Name & HP Sprite
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  drawOperatorNameSprite(ctx, player.name, player.hp, player.team);
  const hpBarTex = new THREE.CanvasTexture(canvas);
  hpBarTex.colorSpace = THREE.SRGBColorSpace;
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: hpBarTex, transparent: true, depthTest: true })
  );
  nameSprite.position.set(0, 2.34, 0);
  nameSprite.scale.set(1.5, 0.38, 1);

  torsoCore.userData = { playerId: player.id, isHead: false };
  chestPlate.userData = { playerId: player.id, isHead: false };
  L.thigh.userData = { playerId: player.id, isHead: false };
  R.thigh.userData = { playerId: player.id, isHead: false };
  L.shin.userData = { playerId: player.id, isHead: false };
  R.shin.userData = { playerId: player.id, isHead: false };
  headBase.userData = { playerId: player.id, isHead: true };
  visorHitMesh.userData = { playerId: player.id, isHead: true };

  grp.add(L.lg, R.lg, upperBody, nameSprite);
  grp.position.set(player.x, player.y, player.z);
  grp.rotation.y = player.yaw;
  if (opts.addToScene !== false) {
    opts.scene.add(grp);
  }

  return {
    group: grp,
    upperBody,
    leftLeg: L.lg,
    rightLeg: R.lg,
    leftArm,
    rightArm,
    torsoMat: armorMat,
    heldWeaponAnchor,
    heldWeaponId: player.weaponId,
    heldSkinId: player.skinId,
    appearanceKey: getAppearanceKey(player.appearance, player.team),
    headGroup,
    hitMeshes: [torsoCore, chestPlate, L.thigh, R.thigh, L.shin, R.shin, headBase, visorHitMesh],
    nameSprite,
    hpBarCanvas: canvas,
    hpBarCtx: ctx,
    hpBarTex,
    lastDrawnHp: player.hp,
    targetPos: new THREE.Vector3(player.x, player.y, player.z),
    targetYaw: player.yaw,
    targetPitch: player.pitch,
    team: player.team,
    name: player.name,
    alive: player.alive,
    crouching: player.crouching,
    sliding: Boolean(player.sliding),
    sprinting: player.sprinting,
    hitFlashTimer: 0,
    shootAnimTimer: 0,
    walkPhase: 0,
  };
}
