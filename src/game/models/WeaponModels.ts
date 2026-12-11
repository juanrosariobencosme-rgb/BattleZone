import * as THREE from 'three';
import type { GrenadeId, MeleeStyle, WeaponId } from '../../shared/types';
import { GRENADES } from '../../shared/weapons';
import { makeBeveledBox, makeExtrudedSilhouette } from './ProceduralTextures';

export interface WeaponMaterialsCache {
  metalBump: THREE.Texture;
  gripBump: THREE.Texture;
}

export function createBlenderWeaponMesh(
  id: WeaponId,
  scale = 1.0,
  mats?: WeaponMaterialsCache,
  meleeStyle: MeleeStyle = 'tactical'
): THREE.Group {
  const grp = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b424c,
    metalness: 0.72,
    roughness: 0.3,
    bumpMap: mats?.metalBump,
    bumpScale: 0.003,
    clearcoat: 0.22,
    clearcoatRoughness: 0.32,
  });
  const oliveChassisMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c6451,
    metalness: 0.26,
    roughness: 0.56,
    bumpMap: mats?.gripBump,
    bumpScale: 0.003,
    clearcoat: 0.14,
  });
  const whitePanelMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.18,
    roughness: 0.36,
    clearcoat: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    metalness: 0.62,
    roughness: 0.38,
    bumpMap: mats?.metalBump,
    bumpScale: 0.0025,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa4b2,
    metalness: 0.92,
    roughness: 0.18,
    anisotropy: 0.65,
    bumpMap: mats?.metalBump,
    bumpScale: 0.002,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x1b2028,
    roughness: 0.88,
    metalness: 0.08,
    bumpMap: mats?.gripBump,
    bumpScale: 0.008,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x7c3f1d,
    roughness: 0.62,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.2 });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.9,
  });
  const redPinMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.5,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    metalness: 0.08,
    roughness: 0.04,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1,
    ior: 1.52,
  });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    skinnable = false
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (skinnable) m.userData.skinnable = true;
    grp.add(m);
    return m;
  };

  if (id === 'ar' || id === 'nova_rifle' || id === 'phase_carbine') {
    // Bullpup Tactical Assault Rifle (inspired by SA80/Blender bullpup + sci-fi rail cores)
    const bullpupChassis = makeExtrudedSilhouette(
      [
        [-0.38, -0.068], // bottom buttstock
        [-0.39, 0.052], // top buttplate
        [-0.24, 0.056], // cheek rest
        [0.02, 0.06], // upper receiver
        [0.34, 0.054], // handguard top
        [0.36, -0.02], // handguard nose
        [0.14, -0.03], // under barrel step
        [0.04, -0.032], // trigger guard front
        [0.0, -0.145], // pistol grip toe
        [-0.06, -0.145], // grip heel
        [-0.04, -0.04], // grip back
        [-0.14, -0.045], // rear magwell
        [-0.28, -0.062], // stock lower curve
      ],
      0.062,
      0.007,
      [
        [
          [-0.01, -0.025],
          [0.035, -0.025],
          [0.025, -0.065],
          [-0.015, -0.065],
        ],
      ]
    );
    add(bullpupChassis, bodyMat, 0, 0, 0, true);

    // Modular white/olive upper handguard & cheek panel
    add(makeBeveledBox(0.068, 0.054, 0.25, 0.008), whitePanelMat, 0, 0.02, -0.22, true);
    for (let i = 0; i < 4; i++) {
      add(makeBeveledBox(0.072, 0.016, 0.028, 0.003), darkMat, 0, 0.022, -0.14 - i * 0.048);
    }

    // Rubber buttpad + textured pistol grip scales + glowing cyan tech core
    add(makeBeveledBox(0.066, 0.125, 0.028, 0.006), gripMat, 0, -0.008, 0.39);
    add(makeBeveledBox(0.046, 0.095, 0.052, 0.009), gripMat, 0, -0.092, 0.026).rotation.x = -0.22;
    add(makeBeveledBox(0.066, 0.014, 0.14, 0.003), cyanCoreMat, 0, 0.022, 0.04);
    add(new THREE.SphereGeometry(0.007, 8, 8), redPinMat, 0.034, 0.004, 0.08);

    // Top Picatinny rail + SUSAT / ACOG Tactical Scope (LatheGeometry)
    add(makeBeveledBox(0.038, 0.014, 0.44, 0.004), darkMat, 0, 0.064, -0.05);
    const scopePts = [
      new THREE.Vector2(0.024, 0),
      new THREE.Vector2(0.022, 0.04),
      new THREE.Vector2(0.018, 0.06),
      new THREE.Vector2(0.018, 0.14),
      new THREE.Vector2(0.028, 0.17),
      new THREE.Vector2(0.028, 0.21),
      new THREE.Vector2(0, 0.21),
    ];
    const scopeGeo = new THREE.LatheGeometry(scopePts, 16);
    scopeGeo.rotateX(-Math.PI / 2);
    add(scopeGeo, darkMat, 0, 0.104, 0.11);
    add(makeBeveledBox(0.036, 0.028, 0.024, 0.004), bodyMat, 0, 0.078, 0.04);
    add(makeBeveledBox(0.036, 0.028, 0.024, 0.004), bodyMat, 0, 0.078, -0.04);
    add(new THREE.CircleGeometry(0.023, 14), glassMat, 0, 0.104, -0.102);
    add(new THREE.SphereGeometry(0.0045, 8, 8), cyanCoreMat, 0, 0.104, 0.01);

    // Front gas block sight + fluted steel barrel + 3-prong flash hider
    add(makeBeveledBox(0.016, 0.056, 0.028, 0.004), darkMat, 0, 0.068, -0.42);
    const barrelPts = [
      new THREE.Vector2(0.016, 0),
      new THREE.Vector2(0.016, 0.22),
      new THREE.Vector2(0.021, 0.23),
      new THREE.Vector2(0.021, 0.28),
      new THREE.Vector2(0.015, 0.29),
      new THREE.Vector2(0, 0.29),
    ];
    const barrelGeo = new THREE.LatheGeometry(barrelPts, 14);
    barrelGeo.rotateX(-Math.PI / 2);
    add(barrelGeo, metalMat, 0, 0.02, -0.34);

    // Bullpup Curved Ribbed STANAG Magazine (behind grip!)
    const magGrp = new THREE.Group();
    const mag = new THREE.Mesh(makeBeveledBox(0.038, 0.185, 0.066, 0.007), darkMat);
    mag.position.set(0, -0.115, 0.2);
    mag.rotation.x = 0.24;
    const basePlate = new THREE.Mesh(makeBeveledBox(0.042, 0.018, 0.07, 0.004), metalMat);
    basePlate.position.set(0, -0.205, 0.22);
    basePlate.rotation.x = 0.24;
    magGrp.add(mag, basePlate);
    magGrp.userData.animMag = true;
    grp.add(magGrp);

    // Reciprocating Charging Handle
    const boltHandle = add(makeBeveledBox(0.028, 0.016, 0.048, 0.003), metalMat, 0.034, 0.04, -0.02);
    boltHandle.userData.animSlide = true;
  } else if (id === 'burst_rifle') {
    // Aegis-3 DMR / Tactical Pulse Carbine (matching 1_411056e8 row 3-5)
    const dmrFrame = makeExtrudedSilhouette(
      [
        [-0.36, -0.07],
        [-0.37, 0.048],
        [-0.18, 0.048],
        [-0.1, 0.06],
        [0.32, 0.056],
        [0.35, -0.014],
        [0.14, -0.025],
        [0.06, -0.028],
        [0.02, -0.138],
        [-0.04, -0.138],
        [-0.04, -0.036],
        [-0.16, -0.04],
      ],
      0.06,
      0.008
    );
    add(dmrFrame, bodyMat, 0, 0, 0, true);
    add(makeBeveledBox(0.064, 0.12, 0.028, 0.006), gripMat, 0, -0.01, 0.37);
    add(makeBeveledBox(0.046, 0.095, 0.05, 0.008), gripMat, 0, -0.088, 0.01).rotation.x = -0.2;
    add(makeBeveledBox(0.064, 0.014, 0.18, 0.003), cyanCoreMat, 0, 0.018, -0.06);

    // Ventilated Shroud + Extended Match Barrel + Compensator
    for (let i = 0; i < 4; i++) {
      add(makeBeveledBox(0.066, 0.02, 0.026, 0.003), darkMat, 0, 0.022, -0.14 - i * 0.044);
    }
    const bblPts = [
      new THREE.Vector2(0.015, 0),
      new THREE.Vector2(0.015, 0.28),
      new THREE.Vector2(0.022, 0.29),
      new THREE.Vector2(0.022, 0.35),
      new THREE.Vector2(0.014, 0.36),
      new THREE.Vector2(0, 0.36),
    ];
    const bblGeo = new THREE.LatheGeometry(bblPts, 14);
    bblGeo.rotateX(-Math.PI / 2);
    add(bblGeo, metalMat, 0, 0.024, -0.34);

    // Hybrid ACOG Sight + Cyan Laser Dot
    const scopePts = [
      new THREE.Vector2(0.022, 0),
      new THREE.Vector2(0.02, 0.06),
      new THREE.Vector2(0.026, 0.12),
      new THREE.Vector2(0.026, 0.17),
      new THREE.Vector2(0, 0.17),
    ];
    const scopeGeo = new THREE.LatheGeometry(scopePts, 16);
    scopeGeo.rotateX(-Math.PI / 2);
    add(scopeGeo, darkMat, 0, 0.098, 0.08);
    add(new THREE.CircleGeometry(0.021, 14), glassMat, 0, 0.098, -0.092);
    add(makeBeveledBox(0.036, 0.026, 0.12, 0.004), bodyMat, 0, 0.072, 0.0);
    add(new THREE.SphereGeometry(0.005, 8, 8), cyanCoreMat, 0, 0.128, 0.0);

    // Curved Forward Mag (animMag) & Reciprocating Bolt (animSlide)
    const dmrMag = add(makeBeveledBox(0.038, 0.175, 0.062, 0.007), darkMat, 0, -0.105, -0.1);
    dmrMag.rotation.x = 0.2;
    dmrMag.userData.animMag = true;
    const bolt = add(makeBeveledBox(0.024, 0.016, 0.06, 0.003), metalMat, 0.034, 0.034, -0.02);
    bolt.userData.animSlide = true;
  } else if (id === 'lmg' || id === 'scorch_lmg') {
    // Titan-M249 Squad Automatic Machine Gun (matching 22bad8a7 bottom-right LMG!)
    const lmgBody = makeExtrudedSilhouette(
      [
        [-0.36, -0.06],
        [-0.38, 0.055],
        [-0.22, 0.055],
        [-0.14, 0.07],
        [0.36, 0.068],
        [0.38, -0.026],
        [0.16, -0.036],
        [0.02, -0.042],
        [-0.02, -0.145],
        [-0.08, -0.145],
        [-0.08, -0.042],
        [-0.2, -0.05],
      ],
      0.074,
      0.008
    );
    add(lmgBody, bodyMat, 0, 0, 0, true);
    add(makeBeveledBox(0.072, 0.12, 0.03, 0.006), gripMat, 0, -0.005, 0.375);
    add(makeBeveledBox(0.05, 0.1, 0.054, 0.008), gripMat, 0, -0.095, 0.048).rotation.x = -0.22;

    // Perforated Heat Shield Shroud + Heavy Fluted Barrel + Carry Handle
    add(makeBeveledBox(0.066, 0.052, 0.32, 0.01), darkMat, 0, 0.026, -0.28);
    for (let i = 0; i < 6; i++) {
      add(makeBeveledBox(0.07, 0.016, 0.02, 0.003), metalMat, 0, 0.032, -0.16 - i * 0.044);
    }
    const lmgBbl = new THREE.CylinderGeometry(0.019, 0.021, 0.44, 14);
    lmgBbl.rotateX(Math.PI / 2);
    add(lmgBbl, metalMat, 0, 0.026, -0.54);
    // Carry handle loop
    add(makeBeveledBox(0.02, 0.046, 0.16, 0.004), gripMat, 0.036, 0.094, -0.14);

    // Top Feed Cover + Holographic Sight
    const feedCover = add(makeBeveledBox(0.076, 0.024, 0.18, 0.006), darkMat, 0, 0.078, -0.02);
    feedCover.userData.animSlide = true;
    add(makeBeveledBox(0.044, 0.036, 0.068, 0.006), darkMat, 0, 0.106, 0.01);
    add(new THREE.PlaneGeometry(0.028, 0.024), glassMat, 0, 0.108, -0.022);

    // Massive Ammo Box Magazine (animMag) + Exposed Brass Ammo Belt (animBelt)!
    const boxMag = add(makeBeveledBox(0.115, 0.155, 0.11, 0.012), oliveChassisMat, 0, -0.11, -0.08, true);
    boxMag.userData.animMag = true;

    const beltGrp = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const rnd = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.034, 8), brassMat);
      rnd.rotation.x = Math.PI / 2;
      rnd.position.set(0.056, -0.01 + i * 0.015, -0.04 - (i % 2) * 0.012);
      beltGrp.add(rnd);
    }
    beltGrp.userData.animBelt = true;
    grp.add(beltGrp);

    // Front Folded Bipod
    for (const side of [-1, 1]) {
      const leg = add(new THREE.CylinderGeometry(0.009, 0.008, 0.17, 8), metalMat, side * 0.048, -0.07, -0.4);
      leg.rotation.z = side * 0.36;
    }
  } else if (id === 'smg' || id === 'vector_9') {
    // Compact Suppressed Spec-Ops SMG (matching 22bad8a7 & 1_411056e8)
    const smgFrame = makeExtrudedSilhouette(
      [
        [-0.14, -0.02],
        [-0.14, 0.056],
        [0.24, 0.052],
        [0.26, -0.02],
        [0.14, -0.032],
        [0.06, -0.032],
        [0.04, -0.08], // angled magwell front
        [-0.01, -0.07],
        [-0.06, -0.145], // grip heel
        [-0.115, -0.142],
        [-0.095, -0.04],
      ],
      0.058,
      0.007
    );
    add(smgFrame, bodyMat, 0, 0, 0, true);
    add(makeBeveledBox(0.036, 0.012, 0.34, 0.003), darkMat, 0, 0.06, -0.04);

    // Folding skeleton wireframe stock
    add(makeBeveledBox(0.016, 0.018, 0.21, 0.004), metalMat, -0.016, 0.024, 0.24);
    add(makeBeveledBox(0.016, 0.018, 0.21, 0.004), metalMat, 0.016, 0.024, 0.24);
    add(makeBeveledBox(0.042, 0.095, 0.026, 0.006), gripMat, 0, -0.005, 0.345);

    // Baffled Lathe Suppressor
    const supPts = [
      new THREE.Vector2(0.016, 0),
      new THREE.Vector2(0.026, 0.02),
      new THREE.Vector2(0.026, 0.11),
      new THREE.Vector2(0.022, 0.118),
      new THREE.Vector2(0.026, 0.126),
      new THREE.Vector2(0.026, 0.24),
      new THREE.Vector2(0.015, 0.26),
      new THREE.Vector2(0, 0.26),
    ];
    const supGeo = new THREE.LatheGeometry(supPts, 16);
    supGeo.rotateX(-Math.PI / 2);
    add(supGeo, darkMat, 0, 0.018, -0.25);

    // Curved forward magazine (animMag) + brass witness bullets + angled foregrip
    const smgMagGrp = new THREE.Group();
    const smgMag = new THREE.Mesh(makeBeveledBox(0.034, 0.21, 0.045, 0.006), darkMat);
    smgMag.position.set(0, -0.14, -0.055);
    smgMag.rotation.x = 0.26;
    smgMagGrp.add(smgMag);
    for (let i = 0; i < 3; i++) {
      const rnd = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.024, 8), brassMat);
      rnd.position.set(0, -0.1 - i * 0.026, -0.05 + i * 0.007);
      rnd.rotation.x = Math.PI / 2 + 0.26;
      smgMagGrp.add(rnd);
    }
    smgMagGrp.userData.animMag = true;
    grp.add(smgMagGrp);

    const smgBolt = add(makeBeveledBox(0.022, 0.014, 0.045, 0.003), metalMat, 0.032, 0.03, -0.04);
    smgBolt.userData.animSlide = true;

    add(makeBeveledBox(0.034, 0.068, 0.04, 0.007), gripMat, 0, -0.058, -0.17).rotation.x = 0.28;
    add(makeBeveledBox(0.046, 0.098, 0.048, 0.008), gripMat, 0, -0.092, 0.085).rotation.x = -0.24;

    // Holographic reflex optic + cyan tech accent
    add(makeBeveledBox(0.046, 0.04, 0.076, 0.007), darkMat, 0, 0.084, 0.02);
    add(new THREE.PlaneGeometry(0.03, 0.026), glassMat, 0, 0.086, -0.012);
    add(new THREE.SphereGeometry(0.005, 8, 8), cyanCoreMat, 0, 0.086, 0.015);
    add(makeBeveledBox(0.062, 0.012, 0.08, 0.003), cyanCoreMat, 0, 0.022, -0.02);
  } else if (id === 'shotgun') {
    // Swept Tactical Combat Shotgun (matching 22bad8a7 & 1_411056e8)
    const sgBody = makeExtrudedSilhouette(
      [
        [-0.4, -0.085],
        [-0.41, 0.005],
        [-0.17, 0.024],
        [-0.12, 0.056],
        [0.22, 0.054],
        [0.24, -0.028],
        [0.02, -0.03],
        [-0.08, -0.035],
        [-0.14, -0.075], // swept shotgun wrist
        [-0.26, -0.065],
      ],
      0.066,
      0.009
    );
    add(sgBody, bodyMat, 0, 0, 0, true);

    // Chrome bolt ejection port (animSlide) + rubber buttpad
    const sgBolt = add(makeBeveledBox(0.012, 0.03, 0.095, 0.004), metalMat, 0.032, 0.02, -0.06);
    sgBolt.userData.animSlide = true;
    add(makeBeveledBox(0.068, 0.1, 0.028, 0.007), gripMat, 0, -0.04, 0.41);

    // Heavy barrel + underbarrel magazine tube + ribbed pump forend (animPump)
    const bbl = new THREE.CylinderGeometry(0.021, 0.021, 0.56, 16);
    bbl.rotateX(Math.PI / 2);
    add(bbl, metalMat, 0, 0.03, -0.48);
    const tube = new THREE.CylinderGeometry(0.017, 0.017, 0.48, 14);
    tube.rotateX(Math.PI / 2);
    add(tube, darkMat, 0, -0.01, -0.44);

    const pumpGrp = new THREE.Group();
    const pumpCore = new THREE.Mesh(makeBeveledBox(0.07, 0.056, 0.21, 0.012), gripMat);
    pumpCore.position.set(0, -0.012, -0.36);
    pumpGrp.add(pumpCore);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(makeBeveledBox(0.074, 0.058, 0.012, 0.003), darkMat);
      rib.position.set(0, -0.012, -0.29 - i * 0.036);
      pumpGrp.add(rib);
    }
    pumpGrp.userData.animPump = true;
    grp.add(pumpGrp);

    // 5-shell side saddle (crimson + brass bases)
    const shellRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38 });
    for (let i = 0; i < 5; i++) {
      const sx = -0.04;
      const sz = -0.1 + i * 0.03;
      add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.04, 10), shellRed, sx, 0.012, sz);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10), brassMat, sx, -0.01, sz);
    }

    // Ghost-ring rear + glowing front bead
    add(new THREE.TorusGeometry(0.012, 0.003, 8, 14), darkMat, 0, 0.064, 0.06);
    add(new THREE.SphereGeometry(0.007, 10, 10), cyanCoreMat, 0, 0.056, -0.73);
  } else if (id === 'auto_shotgun') {
    // Striker-Drum 12 Auto Shotgun (matching 22bad8a7 row 3-4 drum shotgun!)
    const asBody = makeExtrudedSilhouette(
      [
        [-0.38, -0.062],
        [-0.39, 0.046],
        [0.34, 0.05],
        [0.36, -0.02],
        [0.14, -0.028],
        [-0.02, -0.036],
        [-0.05, -0.14],
        [-0.11, -0.14],
        [-0.1, -0.038],
        [-0.22, -0.046],
      ],
      0.068,
      0.008
    );
    add(asBody, bodyMat, 0, 0, 0, true);
    add(makeBeveledBox(0.07, 0.11, 0.026, 0.006), gripMat, 0, -0.008, 0.39);
    add(makeBeveledBox(0.048, 0.095, 0.048, 0.008), gripMat, 0, -0.09, 0.075).rotation.x = -0.22;

    // Vented Shroud + Heavy Barrel
    add(makeBeveledBox(0.068, 0.054, 0.24, 0.01), darkMat, 0, 0.02, -0.26);
    const asBbl = new THREE.CylinderGeometry(0.022, 0.022, 0.32, 16);
    asBbl.rotateX(Math.PI / 2);
    add(asBbl, metalMat, 0, 0.024, -0.45);

    // Massive Cylindrical 12-Gauge Drum Magazine (animMag)!
    const drumGrp = new THREE.Group();
    const drumMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.095, 20), darkMat);
    drumMesh.rotation.x = Math.PI / 2;
    drumMesh.position.set(0, -0.105, -0.09);
    const drumHub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.104, 14), redPinMat);
    drumHub.rotation.x = Math.PI / 2;
    drumHub.position.set(0, -0.105, -0.09);
    drumGrp.add(drumMesh, drumHub);
    drumGrp.userData.animMag = true;
    grp.add(drumGrp);

    // Reciprocating Charging Bolt + Vertical Foregrip + Reflex Sight
    const asBolt = add(makeBeveledBox(0.026, 0.018, 0.065, 0.004), metalMat, 0.036, 0.028, -0.05);
    asBolt.userData.animSlide = true;
    add(makeBeveledBox(0.038, 0.085, 0.04, 0.008), gripMat, 0, -0.065, -0.26);
    add(makeBeveledBox(0.044, 0.036, 0.072, 0.006), darkMat, 0, 0.074, 0.0);
    add(new THREE.PlaneGeometry(0.028, 0.022), glassMat, 0, 0.076, -0.035);
  } else if (id === 'sniper' || id === 'eclipse_x') {
    // Precision Thumbhole Sniper Chassis (AWP Olive / Arctic White reference 224339 & 224321)
    const chassis = makeExtrudedSilhouette(
      [
        [-0.44, -0.085], // bottom buttpad
        [-0.45, 0.036], // top buttpad
        [-0.24, 0.036], // cheek bridge
        [-0.14, 0.044], // receiver rear
        [0.44, 0.04], // extended forend tip
        [0.46, -0.018], // forend nose
        [0.06, -0.034], // magwell front
        [-0.08, -0.04], // trigger guard front
        [-0.14, -0.125], // pistol grip toe
        [-0.21, -0.125], // grip heel
        [-0.26, -0.078], // lower stock bridge
      ],
      0.064,
      0.009,
      [
        // True cutout thumbhole!
        [
          [-0.38, -0.052],
          [-0.38, 0.008],
          [-0.24, 0.008],
          [-0.24, -0.045],
        ],
      ]
    );
    add(chassis, oliveChassisMat, 0, 0, 0, true);

    // Adjustable leather/rubber cheek riser & buttpad + steel bolt + mag
    add(makeBeveledBox(0.052, 0.028, 0.14, 0.008), leatherMat, 0, 0.048, 0.31);
    add(makeBeveledBox(0.068, 0.128, 0.028, 0.007), gripMat, 0, -0.024, 0.45);
    const snpMag = add(makeBeveledBox(0.05, 0.095, 0.086, 0.007), darkMat, 0, -0.072, -0.02);
    snpMag.userData.animMag = true;
    add(makeBeveledBox(0.044, 0.034, 0.34, 0.005), darkMat, 0, 0.052, -0.04); // upper steel receiver

    // Bolt handle + ball knob (animSlide)
    const boltGrp = new THREE.Group();
    const boltArm = new THREE.Mesh(makeBeveledBox(0.036, 0.014, 0.016, 0.003), metalMat);
    boltArm.position.set(0.038, 0.042, 0.1);
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), darkMat);
    boltKnob.position.set(0.058, 0.032, 0.105);
    boltGrp.add(boltArm, boltKnob);
    boltGrp.userData.animSlide = true;
    grp.add(boltGrp);

    // Fluted Match Barrel + Dual-Baffle Tank Muzzle Brake
    const snpPts = [
      new THREE.Vector2(0.021, 0),
      new THREE.Vector2(0.016, 0.56),
      new THREE.Vector2(0.029, 0.57),
      new THREE.Vector2(0.029, 0.61),
      new THREE.Vector2(0.02, 0.62),
      new THREE.Vector2(0.029, 0.63),
      new THREE.Vector2(0.026, 0.68),
      new THREE.Vector2(0, 0.68),
    ];
    const snpGeo = new THREE.LatheGeometry(snpPts, 16);
    snpGeo.rotateX(-Math.PI / 2);
    add(snpGeo, metalMat, 0, 0.028, -0.34);

    // Precision Lathe Telescopic Scope + Twin Mounts + Turrets + Coated Objective Lens
    const scopePts = [
      new THREE.Vector2(0.03, 0),
      new THREE.Vector2(0.022, 0.05),
      new THREE.Vector2(0.022, 0.25),
      new THREE.Vector2(0.038, 0.3),
      new THREE.Vector2(0.038, 0.4),
      new THREE.Vector2(0, 0.4),
    ];
    const scopeGeo = new THREE.LatheGeometry(scopePts, 18);
    scopeGeo.rotateX(-Math.PI / 2);
    add(scopeGeo, darkMat, 0, 0.108, 0.13);
    add(makeBeveledBox(0.04, 0.03, 0.024, 0.004), bodyMat, 0, 0.076, 0.03);
    add(makeBeveledBox(0.04, 0.03, 0.024, 0.004), bodyMat, 0, 0.076, -0.09);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 10), metalMat, 0, 0.138, -0.03);
    add(new THREE.CircleGeometry(0.034, 16), glassMat, 0, 0.108, -0.272);

    // Deployed Twin Front Bipod Legs (matching AWP 224339)
    add(makeBeveledBox(0.044, 0.028, 0.05, 0.005), darkMat, 0, -0.026, -0.4);
    for (const side of [-1, 1]) {
      const leg = add(new THREE.CylinderGeometry(0.008, 0.007, 0.19, 10), metalMat, side * 0.048, -0.095, -0.4);
      leg.rotation.z = side * 0.42;
      const foot = add(new THREE.CylinderGeometry(0.014, 0.016, 0.018, 10), gripMat, side * 0.084, -0.175, -0.4);
      foot.rotation.z = side * 0.42;
    }
  } else if (id === 'arctic_sniper') {
    // Boreal-338 White Ergonomic Tactical Suppressed Sniper (exact match to 224321!)
    const arcticChassis = makeExtrudedSilhouette(
      [
        [-0.43, -0.085],
        [-0.44, 0.034],
        [-0.22, 0.038],
        [-0.12, 0.048],
        [0.39, 0.042],
        [0.41, -0.015],
        [0.14, -0.032],
        [-0.08, -0.042],
        [-0.14, -0.132],
        [-0.22, -0.128],
        [-0.28, -0.068],
      ],
      0.062,
      0.01,
      [
        [
          [-0.37, -0.05],
          [-0.37, 0.005],
          [-0.27, 0.005],
          [-0.27, -0.042],
        ],
      ]
    );
    add(arcticChassis, whitePanelMat, 0, 0, 0, true);
    add(makeBeveledBox(0.066, 0.124, 0.026, 0.007), gripMat, 0, -0.024, 0.44);
    add(makeBeveledBox(0.048, 0.036, 0.34, 0.006), darkMat, 0, 0.054, -0.03);
    const arcMag = add(makeBeveledBox(0.046, 0.095, 0.075, 0.006), darkMat, 0, -0.07, -0.04);
    arcMag.userData.animMag = true;

    // Reciprocating Matte-Black Bolt Handle
    const arcBolt = new THREE.Group();
    const arcArm = new THREE.Mesh(makeBeveledBox(0.038, 0.014, 0.016, 0.003), metalMat);
    arcArm.position.set(0.038, 0.046, 0.09);
    const arcKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), darkMat);
    arcKnob.position.set(0.058, 0.036, 0.095);
    arcBolt.add(arcArm, arcKnob);
    arcBolt.userData.animSlide = true;
    grp.add(arcBolt);

    // M-LOK Forend Slots + Heavy Suppressor (224321)
    for (let i = 0; i < 4; i++) {
      add(makeBeveledBox(0.066, 0.012, 0.036, 0.003), darkMat, 0, 0.016, -0.18 - i * 0.052);
    }
    const supPts = [
      new THREE.Vector2(0.015, 0),
      new THREE.Vector2(0.015, 0.22),
      new THREE.Vector2(0.028, 0.23),
      new THREE.Vector2(0.028, 0.44),
      new THREE.Vector2(0.022, 0.45),
      new THREE.Vector2(0, 0.45),
    ];
    const supGeo = new THREE.LatheGeometry(supPts, 16);
    supGeo.rotateX(-Math.PI / 2);
    add(supGeo, darkMat, 0, 0.03, -0.36);

    // Large Precision Scope
    const scopePts = [
      new THREE.Vector2(0.028, 0),
      new THREE.Vector2(0.021, 0.05),
      new THREE.Vector2(0.021, 0.22),
      new THREE.Vector2(0.037, 0.28),
      new THREE.Vector2(0.037, 0.37),
      new THREE.Vector2(0, 0.37),
    ];
    const scopeGeo = new THREE.LatheGeometry(scopePts, 18);
    scopeGeo.rotateX(-Math.PI / 2);
    add(scopeGeo, darkMat, 0, 0.11, 0.12);
    add(makeBeveledBox(0.038, 0.03, 0.024, 0.004), darkMat, 0, 0.078, 0.02);
    add(makeBeveledBox(0.038, 0.03, 0.024, 0.004), darkMat, 0, 0.078, -0.09);
    add(new THREE.CircleGeometry(0.033, 16), glassMat, 0, 0.11, -0.252);
  } else if (
    id === 'pistol' ||
    id === 'pulse_pistol' ||
    id === 'rail_pistol' ||
    id === 'shock_pistol' ||
    id === 'meteor_pistol'
  ) {
    // Sculpted Sci-Fi Tactical Sidearm (matching 1_411056e8 row 1-2)
    const frame = makeExtrudedSilhouette(
      [
        [-0.085, 0.005],
        [-0.075, 0.024],
        [0.195, 0.022],
        [0.195, -0.02],
        [0.09, -0.024],
        [0.08, -0.006],
        [0.015, -0.008],
        [-0.01, -0.04],
        [-0.035, -0.138], // grip toe
        [-0.092, -0.132], // grip heel
        [-0.068, -0.026],
      ],
      0.04,
      0.007
    );
    add(frame, darkMat, 0, 0, 0);

    // Heavy milled beveled slide (animSlide) + front/rear serrations + glowing cyan tech slot
    const slideGrp = new THREE.Group();
    const slideMesh = new THREE.Mesh(makeBeveledBox(0.044, 0.044, 0.28, 0.008), bodyMat);
    slideMesh.position.set(0, 0.038, -0.065);
    slideMesh.userData.skinnable = true;
    slideGrp.add(slideMesh);
    for (let i = 0; i < 4; i++) {
      const ser = new THREE.Mesh(makeBeveledBox(0.047, 0.028, 0.006, 0.002), darkMat);
      ser.position.set(0, 0.038, 0.04 - i * 0.014);
      slideGrp.add(ser);
    }
    const vent = new THREE.Mesh(makeBeveledBox(0.046, 0.01, 0.075, 0.002), cyanCoreMat);
    vent.position.set(0, 0.034, -0.08);
    const fs = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), cyanCoreMat);
    fs.position.set(0, 0.064, -0.19);
    const rsL = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), cyanCoreMat);
    rsL.position.set(-0.01, 0.064, 0.065);
    const rsR = rsL.clone();
    rsR.position.x = 0.01;
    slideGrp.add(vent, fs, rsL, rsR);
    slideGrp.userData.animSlide = true;
    grp.add(slideGrp);

    add(makeBeveledBox(0.007, 0.022, 0.011, 0.002), metalMat, 0, -0.014, -0.042).rotation.x = 0.25;

    // Textured grip scales + detachable mag baseplate (animMag) + underbarrel crimson laser
    add(makeBeveledBox(0.043, 0.095, 0.046, 0.008), gripMat, 0, -0.072, 0.045).rotation.x = -0.24;
    const magPlate = add(makeBeveledBox(0.042, 0.022, 0.052, 0.004), brassMat, 0, -0.132, 0.06);
    magPlate.rotation.x = -0.24;
    magPlate.userData.animMag = true;
    add(makeBeveledBox(0.028, 0.024, 0.078, 0.005), darkMat, 0, -0.026, -0.15);
    add(new THREE.CircleGeometry(0.009, 10), redPinMat, 0, -0.026, -0.19);

    // Threaded steel barrel
    const bbl = new THREE.CylinderGeometry(0.011, 0.011, 0.055, 12);
    bbl.rotateX(Math.PI / 2);
    add(bbl, metalMat, 0, 0.036, -0.22);
  } else if (id === 'heavy_pistol') {
    // Fang-50 Heavy Tactical Handcannon (matching 1_411056e8 row 2 center)
    const hpFrame = makeExtrudedSilhouette(
      [
        [-0.09, 0.004],
        [-0.08, 0.024],
        [0.24, 0.024],
        [0.24, -0.026],
        [0.12, -0.028],
        [0.09, -0.006],
        [0.015, -0.008],
        [-0.01, -0.042],
        [-0.035, -0.145],
        [-0.095, -0.138],
        [-0.07, -0.028],
      ],
      0.046,
      0.008
    );
    add(hpFrame, darkMat, 0, 0, 0);

    // Heavy Compensated Slide (animSlide) + Reflex Micro-Optic
    const hpSlide = new THREE.Group();
    const slideBody = new THREE.Mesh(makeBeveledBox(0.05, 0.05, 0.33, 0.009), bodyMat);
    slideBody.position.set(0, 0.042, -0.085);
    slideBody.userData.skinnable = true;
    const comp = new THREE.Mesh(makeBeveledBox(0.048, 0.058, 0.07, 0.006), metalMat);
    comp.position.set(0, 0.036, -0.23);
    const vent = new THREE.Mesh(makeBeveledBox(0.052, 0.014, 0.09, 0.003), cyanCoreMat);
    vent.position.set(0, 0.042, -0.09);
    const optic = new THREE.Mesh(makeBeveledBox(0.038, 0.028, 0.055, 0.005), darkMat);
    optic.position.set(0, 0.078, 0.01);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.02), glassMat);
    lens.position.set(0, 0.08, -0.016);
    hpSlide.add(slideBody, comp, vent, optic, lens);
    hpSlide.userData.animSlide = true;
    grp.add(hpSlide);

    add(makeBeveledBox(0.046, 0.1, 0.05, 0.008), gripMat, 0, -0.075, 0.045).rotation.x = -0.24;
    const hpMag = add(makeBeveledBox(0.044, 0.028, 0.054, 0.005), metalMat, 0, -0.138, 0.062);
    hpMag.rotation.x = -0.24;
    hpMag.userData.animMag = true;
    add(makeBeveledBox(0.032, 0.026, 0.08, 0.005), darkMat, 0, -0.028, -0.17);
    add(new THREE.CircleGeometry(0.01, 10), redPinMat, 0, -0.028, -0.212);
  } else if (id === 'revolver' || id === 'nova_revolver') {
    // Sculpted .44 Tactical Revolver (matching 1_411056e8 top-right & row-2 right)
    const revFrame = makeExtrudedSilhouette(
      [
        [-0.075, 0.048],
        [0.095, 0.052],
        [0.32, 0.05],
        [0.32, -0.006],
        [0.085, -0.01],
        [0.02, -0.04],
        [-0.042, -0.042],
        [-0.07, -0.135],
        [-0.13, -0.118],
        [-0.085, -0.005],
      ],
      0.04,
      0.008,
      [
        [
          [-0.02, -0.004],
          [0.025, -0.004],
          [0.015, -0.032],
          [-0.025, -0.032],
        ],
      ]
    );
    add(revFrame, bodyMat, 0, 0, 0, true);

    // Revolving 6-Chamber Cylinder Group (animCylinder rotates around Z!)
    const cylGrp = new THREE.Group();
    cylGrp.position.set(0, 0.022, -0.045);
    const cylGeo = new THREE.CylinderGeometry(0.031, 0.031, 0.076, 16);
    cylGeo.rotateX(Math.PI / 2);
    cylGrp.add(new THREE.Mesh(cylGeo, metalMat));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.08, 8), brassMat);
      ch.position.set(Math.cos(ang) * 0.018, Math.sin(ang) * 0.018, 0);
      ch.rotation.x = Math.PI / 2;
      cylGrp.add(ch);
    }
    cylGrp.userData.animCylinder = true;
    grp.add(cylGrp);

    // Heavy inner barrel + spur hammer + cyan tech pin + contoured grip scales
    const bbl = new THREE.CylinderGeometry(0.013, 0.013, 0.26, 14);
    bbl.rotateX(Math.PI / 2);
    add(bbl, metalMat, 0, 0.036, -0.21);
    const hammer = add(makeBeveledBox(0.012, 0.026, 0.034, 0.004), metalMat, 0, 0.056, 0.068);
    hammer.rotation.x = -0.45;
    hammer.userData.animSlide = true;
    add(new THREE.SphereGeometry(0.006, 8, 8), cyanCoreMat, 0.022, 0.015, 0.03);
    add(makeBeveledBox(0.044, 0.11, 0.05, 0.011), gripMat, 0, -0.068, 0.075).rotation.x = -0.35;
    add(new THREE.SphereGeometry(0.0055, 8, 8), cyanCoreMat, 0, 0.056, -0.305);
  } else {
    // Selectable Melee Styles matching ALL user melee screenshots!
    grp.add(createMeleeWeaponMesh(meleeStyle, mats));
  }

  grp.scale.setScalar(scale);
  return grp;
}

export function createMeleeWeaponMesh(
  style: MeleeStyle = 'tactical',
  mats?: WeaponMaterialsCache
): THREE.Group {
  const grp = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    metalness: 0.65,
    roughness: 0.35,
    bumpMap: mats?.metalBump,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xa1aab8,
    metalness: 0.92,
    roughness: 0.18,
    anisotropy: 0.7,
    bumpMap: mats?.metalBump,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.08,
    bumpMap: mats?.gripBump,
    bumpScale: 0.007,
  });

  if (style === 'plasma_katana') {
    const bladeMat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      emissive: 0x0891b2,
      emissiveIntensity: 1.7,
      metalness: 0.25,
      roughness: 0.12,
      clearcoat: 1,
    });
    const blade = new THREE.Mesh(makeExtrudedSilhouette(
      [[-0.018, -0.15], [0.018, -0.15], [0.026, 0.23], [0, 0.31], [-0.026, 0.23]],
      0.016,
      0.004
    ), bladeMat);
    blade.position.set(0, 0.04, -0.06);
    const guard = new THREE.Mesh(makeBeveledBox(0.11, 0.018, 0.035, 0.004), darkMat);
    guard.position.set(0, -0.08, -0.06);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.18, 12), gripMat);
    grip.position.set(0, -0.17, -0.06);
    grip.rotation.x = -0.16;
    grp.add(blade, guard, grip);
    return grp;
  }

  if (style === 'ion_claymore') {
    const ionMat = new THREE.MeshPhysicalMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 1.35,
      metalness: 0.72,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    const blade = new THREE.Mesh(
      makeExtrudedSilhouette(
        [[-0.04, -0.16], [0.04, -0.16], [0.08, 0.23], [0, 0.34], [-0.08, 0.23]],
        0.026,
        0.004
      ),
      ionMat
    );
    blade.position.set(0, 0.03, -0.06);
    const guard = new THREE.Mesh(makeBeveledBox(0.17, 0.025, 0.05, 0.004), darkMat);
    guard.position.set(0, -0.11, -0.06);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.18, 12), gripMat);
    grip.position.set(0, -0.2, -0.06);
    grip.rotation.x = -0.18;
    grp.add(blade, guard, grip);
    return grp;
  }

  if (style === 'ember_spear') {
    const emberMat = new THREE.MeshPhysicalMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.55,
      metalness: 0.48,
      roughness: 0.22,
      clearcoat: 0.8,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.46, 12), gripMat);
    shaft.position.set(0, -0.01, -0.06);
    shaft.rotation.x = -0.12;
    const head = new THREE.Mesh(
      makeExtrudedSilhouette(
        [[-0.02, 0.04], [0.02, 0.04], [0.06, 0.22], [0, 0.31], [-0.06, 0.22]],
        0.018,
        0.004
      ),
      emberMat
    );
    head.position.set(0, 0.19, -0.08);
    grp.add(shaft, head);
    return grp;
  }

  if (style === 'void_sickle') {
    const voidMat = new THREE.MeshPhysicalMaterial({
      color: 0xa855f7,
      emissive: 0x6d28d9,
      emissiveIntensity: 1.45,
      metalness: 0.62,
      roughness: 0.18,
      clearcoat: 0.85,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.38, 12), gripMat);
    shaft.position.set(0, -0.02, -0.06);
    shaft.rotation.x = -0.18;
    const blade = new THREE.Mesh(makeExtrudedSilhouette(
      [[-0.02, 0.04], [0.09, 0.1], [0.16, 0.2], [0.11, 0.26], [0.02, 0.18]],
      0.022,
      0.005
    ), voidMat);
    blade.position.set(0, 0.13, -0.08);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), voidMat);
    core.position.set(0.02, 0.16, -0.11);
    grp.add(shaft, blade, core);
    return grp;
  }

  if (style === 'pixel_sword') {
    // Faithful Minecraft-style Pixel Diamond Sword (matching 45d22947)
    const darkTeal = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.4, metalness: 0.2 });
    const cyanGem = new THREE.MeshPhysicalMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.15,
      clearcoat: 0.7,
    });
    const goldGrip = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.4 });
    const u = 0.024;
    const vx = (gx: number, gy: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(u, u, u * 0.85), mat);
      m.position.set(0, gy * u * 0.72 - 0.02, -gx * u * 0.72 - 0.02);
      grp.add(m);
    };
    // Diagonal pixel sword grid (rotated cleanly upright in hand)
    for (let i = 0; i < 8; i++) {
      vx(i, i, cyanGem);
      vx(i + 1, i, darkTeal);
      vx(i, i + 1, darkTeal);
    }
    vx(8, 8, cyanGem);
    vx(9, 8, darkTeal);
    vx(8, 9, darkTeal);
    vx(9, 9, darkTeal);
    // Crossguard
    for (const d of [-2, -1, 1, 2]) {
      vx(1 + d, 1 - d, d === -2 || d === 2 ? darkTeal : cyanGem);
    }
    // Grip + Pommel
    vx(-1, -1, goldGrip);
    vx(-2, -2, goldGrip);
    vx(-3, -3, darkTeal);
    return grp;
  }

  if (style === 'ruby_axe') {
    // Dark Iron & Glowing Ruby War Axe (matching f96d77bb top-left)
    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      clearcoat: 1,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.34, 12), gripMat);
    shaft.position.set(0, 0.08, -0.05);
    shaft.rotation.x = -0.22;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12), goldMat);
    collar.position.set(0, 0.19, -0.075);
    collar.rotation.x = -0.22;
    const bladeGeo = makeExtrudedSilhouette(
      [
        [0.01, -0.03],
        [0.12, 0.06],
        [0.14, 0.16],
        [0.01, 0.09],
      ],
      0.018,
      0.004
    );
    const blade = new THREE.Mesh(bladeGeo, darkMat);
    blade.position.set(0, 0.17, -0.075);
    blade.userData.skinnable = true;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), rubyMat);
    crystal.scale.set(0.55, 1.5, 1.2);
    crystal.position.set(0, 0.2, -0.12);
    grp.add(shaft, collar, blade, crystal);
    return grp;
  }

  if (style === 'sapphire_hammer') {
    // Runic Bronze & Sapphire War Hammer (matching f96d77bb top-center)
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb4833e, metalness: 0.78, roughness: 0.32 });
    const sapMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.75,
      roughness: 0.14,
      clearcoat: 1,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 12), gripMat);
    shaft.position.set(0, 0.07, -0.05);
    shaft.rotation.x = -0.2;
    const head = new THREE.Mesh(makeBeveledBox(0.095, 0.09, 0.18, 0.012), bronzeMat);
    head.position.set(0, 0.21, -0.08);
    head.rotation.x = -0.2;
    head.userData.skinnable = true;
    const gemF = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), sapMat);
    gemF.position.set(0, 0.23, -0.175);
    const gemB = gemF.clone();
    gemB.position.set(0, 0.19, 0.015);
    grp.add(shaft, head, gemF, gemB);
    return grp;
  }

  if (style === 'amethyst_sword') {
    // Silver Longsword with Amethyst Fuller Gems (matching f96d77bb top-right)
    const ameMat = new THREE.MeshPhysicalMaterial({
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 0.8,
      roughness: 0.14,
      clearcoat: 1,
    });
    const bladeGeo = makeExtrudedSilhouette(
      [
        [0, 0],
        [0.022, 0.02],
        [0.018, 0.24],
        [0, 0.31],
        [-0.018, 0.24],
        [-0.022, 0.02],
      ],
      0.012,
      0.003
    );
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, 0.05, -0.08);
    blade.rotation.x = -0.25;
    blade.userData.skinnable = true;
    const guard = new THREE.Mesh(makeBeveledBox(0.024, 0.02, 0.11, 0.005), steelMat);
    guard.position.set(0, 0.05, -0.08);
    guard.rotation.x = -0.25;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.11, 10), gripMat);
    grip.position.set(0, -0.01, -0.065);
    grip.rotation.x = -0.25;
    grp.add(blade, guard, grip);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), ameMat);
      g.position.set(0, 0.11 + i * 0.046, -0.095 - i * 0.012);
      grp.add(g);
    }
    return grp;
  }

  if (style === 'jade_dagger') {
    // Ornate Bronze & Translucent Jade Crystal Dagger (matching f96d77bb bottom-left)
    const jadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      clearcoat: 1,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x926b36, metalness: 0.72, roughness: 0.32 });
    const bladeGeo = makeExtrudedSilhouette(
      [
        [0, 0],
        [0.024, 0.02],
        [0.02, 0.19],
        [0, 0.25],
        [-0.018, 0.18],
        [-0.02, 0.02],
      ],
      0.014,
      0.004
    );
    const blade = new THREE.Mesh(bladeGeo, jadeMat);
    blade.position.set(0, 0.04, -0.075);
    blade.rotation.x = -0.28;
    blade.userData.skinnable = true;
    const guard = new THREE.Mesh(makeBeveledBox(0.032, 0.026, 0.075, 0.006), bronzeMat);
    guard.position.set(0, 0.038, -0.072);
    guard.rotation.x = -0.28;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.1, 10), gripMat);
    grip.position.set(0, -0.02, -0.055);
    grip.rotation.x = -0.28;
    grp.add(blade, guard, grip);
    return grp;
  }

  // Default: Sculpted Recurve Tactical Bowie Combat Knife (exact match to 22bad8a7 bottom-right!)
  const bladeGeo = makeExtrudedSilhouette(
    [
      [0, 0],
      [0.022, 0.01], // bolster edge
      [0.034, 0.14], // curved recurve belly
      [0.028, 0.22], // drop point curve
      [0.002, 0.265], // razor tip
      [-0.018, 0.19], // false swedge
      [-0.018, 0], // spine base
    ],
    0.009,
    0.0025
  );
  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.position.set(0, 0.045, -0.07);
  blade.rotation.x = -0.32;
  blade.userData.skinnable = true;

  // Spine fuller groove + finger-grooved G10 handle + crossguard + pommel
  const guard = new THREE.Mesh(makeBeveledBox(0.026, 0.018, 0.068, 0.004), darkMat);
  guard.position.set(0, 0.042, -0.068);
  guard.rotation.x = -0.32;

  const handle = new THREE.Mesh(makeBeveledBox(0.024, 0.112, 0.034, 0.008), gripMat);
  handle.position.set(0, -0.018, -0.048);
  handle.rotation.x = -0.32;

  const pommel = new THREE.Mesh(makeBeveledBox(0.026, 0.022, 0.038, 0.005), darkMat);
  pommel.position.set(0, -0.072, -0.03);
  pommel.rotation.x = -0.32;

  grp.add(blade, guard, handle, pommel);
  return grp;
}

export function createBlenderGrenadeMesh(
  type: GrenadeId,
  customColor?: string
): { group: THREE.Group; ledMat: THREE.MeshStandardMaterial } {
  const grp = new THREE.Group();
  const def = GRENADES[type];
  const primaryHex = customColor || def.color;

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    metalness: 0.68,
    roughness: 0.3,
    clearcoat: 0.35,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
  const ledColor =
    type === 'frag'
      ? 0xef4444
      : type === 'incendiary'
        ? 0xf97316
        : type === 'flash'
          ? 0xbae6fd
          : type === 'plasma'
            ? 0x06b6d4
            : type === 'cluster'
              ? 0xeab308
              : 0x38bdf8;
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColor,
    emissive: ledColor,
    emissiveIntensity: 1.8,
  });

  if (type === 'frag') {
    const pts = [
      new THREE.Vector2(0, -0.11),
      new THREE.Vector2(0.048, -0.1),
      new THREE.Vector2(0.088, -0.03),
      new THREE.Vector2(0.092, 0.03),
      new THREE.Vector2(0.06, 0.095),
      new THREE.Vector2(0.035, 0.12),
      new THREE.Vector2(0.035, 0.155),
      new THREE.Vector2(0, 0.155),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), shellMat);
    grp.add(body);

    for (const ry of [-0.045, 0, 0.045]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.008, 6, 16), darkSteelMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      grp.add(rib);
    }
  } else if (type === 'smoke') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.24, 16), darkSteelMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.07, 16), shellMat);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.035, 16), silverMat);
    topCap.position.y = 0.135;
    grp.add(can, band, topCap);
  } else if (type === 'flash') {
    // M84 Hexagonal Stun Flashbang Canister with glowing blast ports
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.22, 6), silverMat);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.045, 6), darkSteelMat);
    collar.position.y = 0.09;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 6), darkSteelMat);
    base.position.y = -0.095;
    grp.add(body, collar, base);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const port = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), ledMat);
      port.position.set(Math.cos(ang) * 0.064, 0, Math.sin(ang) * 0.064);
      grp.add(port);
    }
  } else if (type === 'plasma') {
    // Glowing Cyan EMP Plasma Orb + Crossed Containment Rings
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 2.2 })
    );
    core.userData.isCore = true;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.012, 8, 22), darkSteelMat);
    ring1.rotation.x = 0.65;
    ring1.userData.spinAxis = 'x';
    ring1.userData.spinSpeed = 14;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.012, 8, 22), silverMat);
    ring2.rotation.y = 0.78;
    ring2.userData.spinAxis = 'y';
    ring2.userData.spinSpeed = -17;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.05, 12), darkSteelMat);
    cap.position.y = 0.1;
    grp.add(core, ring1, ring2, cap);
  } else if (type === 'cluster') {
    // Segmented Amber Cluster Bomb with 3 Radial Sub-Charges
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.19, 12), darkSteelMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 12), shellMat);
    band.userData.spinAxis = 'y';
    band.userData.spinSpeed = 10;
    grp.add(hub, band);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.075, 6, 10), shellMat);
      pod.position.set(Math.cos(ang) * 0.068, -0.01, Math.sin(ang) * 0.068);
      pod.userData.isPod = true;
      grp.add(pod);
    }
  } else {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.8 })
    );
    core.userData.isCore = true;
    const topRing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 14), darkSteelMat);
    topRing.position.y = 0.09;
    const botRing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 14), darkSteelMat);
    botRing.position.y = -0.09;
    grp.add(core, topRing, botRing);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.22, 0.016), shellMat);
      bar.position.set(Math.cos(ang) * 0.068, 0, Math.sin(ang) * 0.068);
      grp.add(bar);
    }
  }

  const spoon = new THREE.Mesh(makeBeveledBox(0.022, 0.11, 0.012, 0.003), silverMat);
  spoon.position.set(0.075, 0.06, 0);
  spoon.rotation.z = -0.28;
  spoon.userData.isSpoon = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 14), silverMat);
  ring.position.set(-0.045, 0.145, 0);
  ring.userData.isPinRing = true;
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), ledMat);
  led.position.set(0, 0.155, 0);
  grp.add(spoon, ring, led);

  return { group: grp, ledMat };
}
