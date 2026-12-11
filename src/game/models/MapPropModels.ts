import * as THREE from 'three';
import { getArchSubBoxes, type GameMapDef, type MapBlock } from '../../shared/maps';
import {
  createBarrelHazardTexture,
  createContainerTexture,
  createCrateTexture,
  createRampTexture,
  makeBeveledBox,
} from './ProceduralTextures';

export interface BarrelVisualRef {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  proxy: THREE.Mesh;
  drumMat: THREE.MeshPhysicalMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  hitShakeTimer: number;
  heatLevel: number;
  respawnAnim: number;
}

export interface MapBuildContext {
  mapGroup: THREE.Group;
  animatedProps: THREE.Object3D[];
  mapRaycastTargets: THREE.Object3D[];
  barrelRefs?: Map<string, BarrelVisualRef>;
  proceduralTextures: THREE.Texture[];
  lowPerformanceMode: boolean;
  maxAniso: number;
  concreteBump: THREE.Texture;
}

export function buildBlenderMapBlock(
  b: MapBlock,
  theme: GameMapDef['theme'],
  ctx: MapBuildContext,
  barrelId?: string
) {
  const grp = new THREE.Group();
  grp.position.set(b.x, b.y, b.z);
  const cast = !ctx.lowPerformanceMode;

  // Raycast proxies synced accurately with server rayMapDistance
  if (b.kind === 'arch') {
    for (const sub of getArchSubBoxes(b)) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(sub.w, sub.h, sub.d),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      p.position.set(sub.x - b.x, sub.y - b.y + sub.h / 2, sub.z - b.z);
      grp.add(p);
      ctx.mapRaycastTargets.push(p);
    }
  } else if (b.kind !== 'ramp') {
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.y = b.h / 2;
    grp.add(proxy);
    if (b.kind !== 'barrel') {
      ctx.mapRaycastTargets.push(proxy);
    }
  }

  if (b.kind === 'ramp') {
    const alongX = b.rampDir === 'posX' || b.rampDir === 'negX';
    const run = alongX ? b.w : b.d;
    const span = alongX ? b.d : b.w;
    const shape = new THREE.Shape();
    shape.moveTo(-run / 2, 0);
    shape.lineTo(run / 2, 0);
    shape.lineTo(run / 2, b.h);
    shape.closePath();

    const rampGeo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false });
    rampGeo.translate(0, 0, -span / 2);

    const rampTex = createRampTexture(b.color, b.accent ?? 0xf59e0b, ctx.maxAniso);
    ctx.proceduralTextures.push(rampTex);
    const rampMesh = new THREE.Mesh(
      rampGeo,
      new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.62, metalness: 0.28 })
    );
    rampMesh.castShadow = cast;
    rampMesh.receiveShadow = cast;

    if (b.rampDir === 'negX') rampMesh.rotation.y = Math.PI;
    else if (b.rampDir === 'posZ') rampMesh.rotation.y = -Math.PI / 2;
    else if (b.rampDir === 'negZ') rampMesh.rotation.y = Math.PI / 2;

    // Side safety handrails
    const railMat = new THREE.MeshStandardMaterial({ color: b.accent ?? 0xf59e0b, metalness: 0.72, roughness: 0.3 });
    const railLen = Math.hypot(run, b.h);
    const slopeAng = Math.atan2(b.h, run);
    for (const sz of [-span / 2 + 0.12, span / 2 - 0.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.08, 0.08), railMat);
      rail.position.set(0, b.h / 2 + 0.75, sz);
      rail.rotation.z = slopeAng;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), railMat);
      post.position.set(run * 0.42, b.h * 0.92 + 0.35, sz);
      if (b.rampDir === 'negX') {
        rail.rotation.z = -slopeAng;
        post.position.x = -run * 0.42;
      } else if (b.rampDir === 'posZ') {
        rail.rotation.set(0, -Math.PI / 2, slopeAng);
        post.position.set(sz, b.h * 0.92 + 0.35, run * 0.42);
      } else if (b.rampDir === 'negZ') {
        rail.rotation.set(0, Math.PI / 2, slopeAng);
        post.position.set(sz, b.h * 0.92 + 0.35, -run * 0.42);
      }
      grp.add(rail, post);
    }

    grp.add(rampMesh);
    ctx.mapRaycastTargets.push(rampMesh);
  } else if (b.kind === 'silo') {
    const rad = Math.min(b.w, b.d) * 0.48;
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rad * 1.1, 0),
      new THREE.Vector2(rad * 1.1, b.h * 0.1),
      new THREE.Vector2(rad, b.h * 0.13),
      new THREE.Vector2(rad, b.h * 0.78),
      new THREE.Vector2(rad * 0.92, b.h * 0.88),
      new THREE.Vector2(rad * 0.65, b.h * 0.96),
      new THREE.Vector2(rad * 0.25, b.h),
      new THREE.Vector2(0, b.h),
    ];
    const siloMesh = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 24),
      new THREE.MeshPhysicalMaterial({
        color: b.color,
        roughness: 0.36,
        metalness: 0.72,
        clearcoat: 0.2,
      })
    );
    siloMesh.castShadow = cast;
    siloMesh.receiveShadow = cast;
    grp.add(siloMesh);

    const accentMat = new THREE.MeshStandardMaterial({
      color: b.accent ?? 0xf59e0b,
      emissive: b.accent ?? 0xf59e0b,
      emissiveIntensity: theme.surroundKind === 'reactor' || theme.surroundKind === 'grid' ? 1.35 : 0.28,
      roughness: 0.28,
      metalness: 0.72,
    });
    for (const hFrac of [0.32, 0.56, 0.78]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad + 0.09, 0.095, 8, 28), accentMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = b.h * hFrac;
      grp.add(ring);
      if (theme.surroundKind === 'reactor' || theme.surroundKind === 'grid') {
        ctx.animatedProps.push(ring);
      }
    }
    // Vertical maintenance piping & top beacon spire
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    for (const ang of [0, Math.PI]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, b.h * 0.78, 10), pipeMat);
      pipe.position.set(Math.cos(ang) * (rad + 0.14), b.h * 0.39, Math.sin(ang) * (rad + 0.14));
      grp.add(pipe);
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.4, 8), accentMat);
    spire.position.y = b.h + 0.65;
    grp.add(spire);
  } else if (b.kind === 'arch') {
    const alongZ = b.d >= b.w;
    const span = alongZ ? b.d : b.w;
    const depth = alongZ ? b.w : b.d;
    const colThick = Math.min(1.8, span * 0.22);
    const innerHalf = span / 2 - colThick;
    const springY = b.h * 0.62;

    const archShape = new THREE.Shape();
    archShape.moveTo(-span / 2, 0);
    archShape.lineTo(-innerHalf, 0);
    archShape.lineTo(-innerHalf, springY);
    archShape.absarc(0, springY, innerHalf, Math.PI, 0, true);
    archShape.lineTo(innerHalf, 0);
    archShape.lineTo(span / 2, 0);
    archShape.lineTo(span / 2, b.h);
    archShape.lineTo(-span / 2, b.h);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: depth - 0.14,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.08,
      bevelThickness: 0.08,
    });
    archGeo.translate(0, 0, -(depth - 0.14) / 2);

    const archMesh = new THREE.Mesh(
      archGeo,
      new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: 0.64,
        metalness: 0.32,
        bumpMap: ctx.concreteBump,
        bumpScale: 0.015,
      })
    );
    if (alongZ) archMesh.rotation.y = Math.PI / 2;
    archMesh.castShadow = cast;
    archMesh.receiveShadow = cast;
    grp.add(archMesh);

    if (b.accent) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(alongZ ? depth + 0.12 : span + 0.12, 0.24, alongZ ? span + 0.12 : depth + 0.12),
        new THREE.MeshStandardMaterial({
          color: b.accent,
          emissive: b.accent,
          emissiveIntensity: theme.surroundKind === 'grid' ? 1.1 : 0.24,
          roughness: 0.32,
        })
      );
      trim.position.y = b.h - 0.16;
      grp.add(trim);
    }
  } else if (b.kind === 'platform') {
    // Elevated bridge/tower deck with beveled edge, underside I-beam ribs, and corner hazard beacons
    const deckMat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: 0.54,
      metalness: 0.45,
      bumpMap: ctx.concreteBump,
      bumpScale: 0.01,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: b.accent ?? 0xf59e0b,
      emissive: b.accent ?? 0xf59e0b,
      emissiveIntensity: theme.surroundKind === 'grid' || theme.surroundKind === 'reactor' ? 0.95 : 0.22,
      roughness: 0.3,
    });

    const deck = new THREE.Mesh(makeBeveledBox(b.w, b.h, b.d, 0.06), deckMat);
    deck.position.y = b.h / 2;
    deck.castShadow = cast;
    deck.receiveShadow = cast;
    grp.add(deck);

    // Underside I-beam ribs
    const ribCount = Math.max(2, Math.floor(b.w / 4));
    for (let i = 0; i < ribCount; i++) {
      const rx = -b.w * 0.36 + (i / Math.max(1, ribCount - 1)) * b.w * 0.72;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, b.d * 0.94), steelMat);
      rib.position.set(rx, -0.1, 0);
      grp.add(rib);
    }

    // Illuminated edge trim + corner bollards
    const rim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.08, 0.14, b.d + 0.08), accentMat);
    rim.position.y = b.h * 0.35;
    grp.add(rim);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.55, 8), steelMat);
        bollard.position.set(sx * (b.w / 2 - 0.22), b.h + 0.27, sz * (b.d / 2 - 0.22));
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), accentMat);
        lamp.position.set(bollard.position.x, b.h + 0.56, bollard.position.z);
        grp.add(bollard, lamp);
      }
    }
  } else if (b.kind === 'container') {
    const tex = createContainerTexture(b.color, b.accent ?? 0xfef08a, b.label || 'WS-01', ctx.maxAniso);
    ctx.proceduralTextures.push(tex);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44, metalness: 0.58 })
    );
    body.position.y = b.h / 2;
    body.castShadow = cast;
    body.receiveShadow = cast;
    grp.add(body);

    const frameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.color).multiplyScalar(0.5),
      metalness: 0.8,
      roughness: 0.28,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, b.h + 0.06, 8), frameMat);
        post.position.set(sx * (b.w / 2 - 0.08), b.h / 2, sz * (b.d / 2 - 0.08));
        grp.add(post);
      }
    }
    // Roof structural ribs
    const alongX = b.w >= b.d;
    const ribs = Math.floor((alongX ? b.w : b.d) / 1.1);
    for (let i = 0; i < ribs; i++) {
      const t = -0.45 + (i / Math.max(1, ribs - 1)) * 0.9;
      const rMesh = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? 0.18 : b.w * 0.9, 0.08, alongX ? b.d * 0.9 : 0.18),
        frameMat
      );
      rMesh.position.set(alongX ? t * b.w : 0, b.h + 0.04, alongX ? 0 : t * b.d);
      grp.add(rMesh);
    }
  } else if (b.kind === 'crate') {
    const tex = createCrateTexture(b.color, ctx.maxAniso);
    ctx.proceduralTextures.push(tex);
    const crate = new THREE.Mesh(
      makeBeveledBox(b.w, b.h, b.d, 0.06),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.18 })
    );
    crate.position.y = b.h / 2;
    crate.castShadow = cast;
    crate.receiveShadow = cast;
    grp.add(crate);
  } else if (b.kind === 'barrier') {
    const alongX = b.w >= b.d;
    const len = alongX ? b.w : b.d;
    const thick = alongX ? b.d : b.w;
    const profile = new THREE.Shape();
    profile.moveTo(-thick / 2, 0);
    profile.lineTo(thick / 2, 0);
    profile.lineTo(thick * 0.38, b.h * 0.42);
    profile.lineTo(thick * 0.25, b.h);
    profile.lineTo(-thick * 0.25, b.h);
    profile.lineTo(-thick * 0.38, b.h * 0.42);
    profile.closePath();

    const barrierGeo = new THREE.ExtrudeGeometry(profile, {
      depth: len,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    barrierGeo.translate(0, 0, -len / 2);
    const barrierMesh = new THREE.Mesh(
      barrierGeo,
      new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: 0.78,
        metalness: 0.14,
        bumpMap: ctx.concreteBump,
        bumpScale: 0.012,
      })
    );
    if (alongX) barrierMesh.rotation.y = Math.PI / 2;
    barrierMesh.castShadow = cast;
    barrierMesh.receiveShadow = cast;
    grp.add(barrierMesh);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? len : thick * 0.56, 0.16, alongX ? thick * 0.56 : len),
      new THREE.MeshStandardMaterial({
        color: b.accent ?? 0xf59e0b,
        emissive: b.accent ?? 0xf59e0b,
        emissiveIntensity: theme.surroundKind === 'grid' ? 0.9 : 0.2,
        roughness: 0.35,
      })
    );
    stripe.position.y = b.h * 0.82;
    grp.add(stripe);
  } else if (b.kind === 'barrel') {
    const r = Math.min(b.w, b.d) * 0.48;
    const bodyGroup = new THREE.Group();
    const barrelTex = createBarrelHazardTexture(b.color, b.accent ?? 0xfacc15, ctx.maxAniso);
    ctx.proceduralTextures.push(barrelTex);

    const drumMat = new THREE.MeshPhysicalMaterial({
      map: barrelTex,
      roughness: 0.34,
      metalness: 0.72,
      clearcoat: 0.35,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, b.h, 22), drumMat);
    drum.position.y = b.h / 2;
    drum.castShadow = cast;
    drum.receiveShadow = cast;

    const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.88 });
    for (const ry of [0.03, b.h * 0.26, b.h * 0.74, b.h - 0.03]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(r + 0.025, 0.034, 8, 22), ribMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      bodyGroup.add(rib);
    }
    const topLid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.03, 20), ribMat);
    topLid.position.y = b.h - 0.01;
    const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 10), ribMat);
    bung.position.set(r * 0.44, b.h + 0.03, 0);
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.2 })
    );
    gauge.position.set(-r * 0.36, b.h + 0.02, r * 0.2);

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xef4444,
      emissiveIntensity: 2.4,
    });
    const volatileBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), beaconMat);
    volatileBeacon.position.set(0, b.h + 0.06, 0);
    const warningRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.42, 0.014, 6, 16), beaconMat);
    warningRing.rotation.x = Math.PI / 2;
    warningRing.position.set(0, b.h + 0.02, 0);

    // Ground contact shadow pad
    const shadowPad = new THREE.Mesh(
      new THREE.CircleGeometry(r * 1.42, 20),
      new THREE.MeshBasicMaterial({
        color: 0x050810,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    shadowPad.rotation.x = -Math.PI / 2;
    shadowPad.position.y = 0.018;

    bodyGroup.add(drum, topLid, bung, gauge, volatileBeacon, warningRing);
    grp.add(shadowPad, bodyGroup);

    if (barrelId) {
      const proxy = grp.children.find((c) => c instanceof THREE.Mesh && !c.visible) as THREE.Mesh | undefined;
      if (proxy) {
        proxy.userData.barrelId = barrelId;
        ctx.barrelRefs?.set(barrelId, {
          group: grp,
          bodyGroup,
          proxy,
          drumMat,
          beaconMat,
          hitShakeTimer: 0,
          heatLevel: 0,
          respawnAnim: 1,
        });
      }
    }
  } else if (b.kind === 'sandbag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.92, metalness: 0.02 });
    const rows = 3;
    const cols = Math.max(2, Math.round(Math.max(b.w, b.d) / 0.95));
    const alongX = b.w >= b.d;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bagLen = (alongX ? b.w : b.d) / cols - 0.16;
        const bag = new THREE.Mesh(new THREE.CapsuleGeometry(b.h / (rows * 2.1), Math.max(0.2, bagLen), 6, 8), bagMat);
        bag.rotation.z = alongX ? Math.PI / 2 : 0;
        if (!alongX) bag.rotation.x = Math.PI / 2;
        const offset = -Math.max(b.w, b.d) / 2 + (c + 0.5) * (Math.max(b.w, b.d) / cols);
        bag.position.set(
          alongX ? offset : r % 2 === 0 ? 0.06 : -0.06,
          (r + 0.5) * (b.h / rows),
          alongX ? (r % 2 === 0 ? 0.06 : -0.06) : offset
        );
        bag.castShadow = cast;
        bag.receiveShadow = cast;
        grp.add(bag);
      }
    }
  } else if (b.kind === 'tree') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: b.accent ?? 0x78350f, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.72, metalness: 0.04 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, b.h * 0.65, 10), trunkMat);
    trunk.position.y = b.h * 0.32;
    trunk.castShadow = cast;
    grp.add(trunk);

    // Roots & multi-cluster organic canopy
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.9, 6), trunkMat);
      root.position.set(Math.cos(ang) * 0.35, 0.25, Math.sin(ang) * 0.35);
      root.rotation.set(Math.sin(ang) * 0.7, 0, -Math.cos(ang) * 0.7);
      grp.add(root);
    }

    const canopySpecs = [
      [0, b.h * 0.76, 0, 2.05],
      [-1.05, b.h * 0.66, 0.65, 1.35],
      [1.05, b.h * 0.68, -0.55, 1.4],
      [0.2, b.h * 0.92, 0.3, 1.3],
      [-0.4, b.h * 0.84, -0.85, 1.2],
    ];
    for (const [cx, cy, cz, cr] of canopySpecs) {
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), leafMat);
      tuft.position.set(cx, cy, cz);
      tuft.castShadow = cast;
      grp.add(tuft);
    }
  } else if (b.kind === 'train') {
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: b.color,
      metalness: 0.7,
      roughness: 0.26,
      clearcoat: 0.4,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: b.accent ?? 0xfacc15, roughness: 0.3 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.3 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.72,
      clearcoat: 1,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 1.8,
    });

    const car = new THREE.Mesh(makeBeveledBox(b.w, b.h * 0.78, b.d, 0.24), shellMat);
    car.position.y = b.h * 0.56;
    car.castShadow = cast;
    car.receiveShadow = cast;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.04, 0.26, b.d + 0.04), stripeMat);
    stripe.position.y = b.h * 0.42;

    const winBand = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.88, 0.74, b.d + 0.05), glassMat);
    winBand.position.y = b.h * 0.68;

    const roofAc = new THREE.Mesh(makeBeveledBox(b.w * 0.52, 0.24, b.d * 0.55, 0.06), stripeMat);
    roofAc.position.y = b.h * 0.96;

    // Bogie wheels & headlights
    for (const wx of [-b.w * 0.36, -b.w * 0.24, b.w * 0.24, b.w * 0.36]) {
      for (const wz of [-b.d * 0.38, b.d * 0.38]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12), wheelMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.32, wz);
        grp.add(wheel);
      }
    }
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12), headlightMat);
      hl.rotation.z = Math.PI / 2;
      hl.position.set(sx * (b.w / 2 + 0.02), b.h * 0.4, 0);
      grp.add(hl);
    }
    grp.add(car, stripe, winBand, roofAc);
  } else if (b.kind === 'generator') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: 0.42,
      metalness: 0.66,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: b.accent ?? 0xf59e0b,
      emissive: b.accent ?? 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.24,
      metalness: 0.72,
    });
    const body = new THREE.Mesh(makeBeveledBox(b.w, b.h, b.d, 0.12), bodyMat);
    body.position.y = b.h / 2;
    body.castShadow = cast;
    body.receiveShadow = cast;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(b.w * 0.34, 0.09, 8, 20), accentMat);
    coil.position.set(0, b.h * 0.58, b.d / 2 + 0.05);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(b.w * 0.25, b.w * 0.25, 0.1, 16), accentMat);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(0, b.h * 0.58, b.d / 2 + 0.12);
    grp.add(body, coil, fan);
    ctx.animatedProps.push(fan);
  } else if (b.kind === 'antenna') {
    const metalMat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: 0.35,
      metalness: 0.82,
    });
    const signalMat = new THREE.MeshStandardMaterial({
      color: b.accent ?? 0x22d3ee,
      emissive: b.accent ?? 0x22d3ee,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, b.h, 10), metalMat);
    mast.position.y = b.h / 2;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(b.w * 1.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), signalMat);
    dish.scale.set(1, 0.35, 1);
    dish.position.y = b.h * 0.72;
    dish.rotation.x = -0.45;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), signalMat);
    beacon.position.y = b.h + 0.18;
    grp.add(mast, dish, beacon);
    ctx.animatedProps.push(beacon);
  } else if (b.kind === 'neon_sign') {
    const bldg = new THREE.Mesh(
      makeBeveledBox(b.w, b.h, b.d, 0.12),
      new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.48, metalness: 0.45 })
    );
    bldg.position.y = b.h / 2;
    bldg.castShadow = cast;
    bldg.receiveShadow = cast;

    const neonMat = new THREE.MeshStandardMaterial({
      color: b.accent ?? 0x06b6d4,
      emissive: b.accent ?? 0x06b6d4,
      emissiveIntensity: 1.6,
      roughness: 0.18,
    });
    const signBoard = new THREE.Mesh(makeBeveledBox(b.w * 0.84, 0.78, b.d + 0.18, 0.05), neonMat);
    signBoard.position.y = b.h * 0.72;
    const secondStrip = new THREE.Mesh(makeBeveledBox(b.w * 0.65, 0.32, b.d + 0.14, 0.04), neonMat);
    secondStrip.position.y = b.h * 0.45;
    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.1, 0.16, b.d + 0.1), neonMat);
    baseTrim.position.y = 0.2;
    grp.add(bldg, signBoard, secondStrip, baseTrim);
  } else {
    const mainMat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: b.roughness ?? 0.64,
      metalness: b.metalness ?? 0.26,
      bumpMap: ctx.concreteBump,
      bumpScale: 0.012,
    });
    const col = new THREE.Mesh(makeBeveledBox(b.w, b.h, b.d, 0.08), mainMat);
    col.position.y = b.h / 2;
    col.castShadow = cast;
    col.receiveShadow = cast;
    grp.add(col);

    const plinth = new THREE.Mesh(
      makeBeveledBox(b.w + 0.22, 0.36, b.d + 0.22, 0.05),
      new THREE.MeshStandardMaterial({ color: b.accent ?? 0x1e293b, roughness: 0.48, metalness: 0.48 })
    );
    plinth.position.y = 0.18;
    const cap = new THREE.Mesh(
      makeBeveledBox(b.w + 0.16, 0.24, b.d + 0.16, 0.04),
      new THREE.MeshStandardMaterial({ color: b.accent ?? 0x334155, roughness: 0.45, metalness: 0.5 })
    );
    cap.position.y = b.h - 0.12;
    grp.add(plinth, cap);
  }

  ctx.mapGroup.add(grp);
}

export function buildArenaPerimeterAndSurroundings(
  halfX: number,
  halfZ: number,
  theme: GameMapDef['theme'],
  ctx: MapBuildContext
) {
  if (theme.indoor) {
    const wallH = 10.0;
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.42,
      bumpMap: ctx.concreteBump,
      bumpScale: 0.015,
    });
    const segments: [number, number, number, number][] = [
      [0, -halfZ - 0.5, halfX * 2 + 2, 1],
      [0, halfZ + 0.5, halfX * 2 + 2, 1],
      [-halfX - 0.5, 0, 1, halfZ * 2],
      [halfX + 0.5, 0, 1, halfZ * 2],
    ];
    for (const [x, z, w, d] of segments) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
      m.position.set(x, wallH / 2, z);
      m.receiveShadow = !ctx.lowPerformanceMode;
      ctx.mapGroup.add(m);
      ctx.mapRaycastTargets.push(m);
    }

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(halfX * 2 + 2, halfZ * 2 + 2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.5 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallH;
    ctx.mapGroup.add(ceiling);

    const stripMat = new THREE.MeshBasicMaterial({ color: theme.sunColor });
    for (let x = -halfX + 12; x <= halfX - 12; x += 16) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, halfZ * 1.45), stripMat);
      strip.position.set(x, wallH - 0.15, 0);
      ctx.mapGroup.add(strip);
    }
    return;
  }

  // Outdoor Arenas: low safety curbs / natural rocky embankments instead of floating flat box walls
  const curbMat = new THREE.MeshStandardMaterial({
    color: theme.surroundKind === 'dunes' ? 0x9a6d38 : theme.surroundKind === 'snow' ? 0x94a3b8 : 0x334155,
    roughness: 0.78,
    metalness: 0.22,
  });
  const segments: [number, number, number, number][] = [
    [0, -halfZ - 0.5, halfX * 2 + 2, 1],
    [0, halfZ + 0.5, halfX * 2 + 2, 1],
    [-halfX - 0.5, 0, 1, halfZ * 2],
    [halfX + 0.5, 0, 1, halfZ * 2],
  ];
  for (const [x, z, w, d] of segments) {
    const curb = new THREE.Mesh(makeBeveledBox(w, 1.9, d, 0.1), curbMat);
    curb.position.set(x, 0.95, z);
    curb.receiveShadow = !ctx.lowPerformanceMode;
    ctx.mapGroup.add(curb);
    ctx.mapRaycastTargets.push(curb);
  }

  const outerColor =
    theme.surroundKind === 'harbor'
      ? 0x0c4a6e
      : theme.surroundKind === 'snow'
        ? 0xdbeafe
        : theme.surroundKind === 'dunes'
          ? 0xb0895a
          : theme.surroundKind === 'jungle'
            ? 0x2d4a28
            : 0x0b1120;

  const outerPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520),
    new THREE.MeshStandardMaterial({
      color: outerColor,
      roughness: theme.surroundKind === 'harbor' ? 0.15 : 0.9,
      metalness: theme.surroundKind === 'harbor' ? 0.55 : 0.05,
    })
  );
  outerPlane.rotation.x = -Math.PI / 2;
  outerPlane.position.y = -0.5;
  ctx.mapGroup.add(outerPlane);

  // Extended Horizon Surroundings (Cliffs / Dunes / Jungle Cliffs / City Skyscrapers)
  const count = 48;
  const isNatural = theme.surroundKind === 'dunes' || theme.surroundKind === 'jungle' || theme.surroundKind === 'snow';
  const geo = isNatural ? new THREE.DodecahedronGeometry(9, 1) : makeBeveledBox(11, 32, 11, 0.45);
  const mat = new THREE.MeshStandardMaterial({
    color:
      theme.surroundKind === 'jungle'
        ? 0x1e4620
        : theme.surroundKind === 'snow'
          ? 0xcbd5e1
          : theme.surroundKind === 'dunes'
            ? 0xa37c4d
            : 0x1e293b,
    roughness: 0.78,
    metalness: isNatural ? 0.06 : 0.48,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const dist = Math.max(halfX, halfZ) + 28 + (i % 5) * 20;
    const hScale = 0.65 + ((i * 7) % 10) * 0.2;
    dummy.position.set(Math.cos(angle) * dist, (isNatural ? 6.5 : 15) * hScale - 0.5, Math.sin(angle) * dist);
    dummy.rotation.y = angle + i;
    dummy.scale.set(1.0 + (i % 3) * 0.4, hScale, 1.0 + (i % 2) * 0.4);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.computeBoundingSphere();
  ctx.mapGroup.add(inst);

  if (theme.surroundKind === 'harbor') {
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.65, roughness: 0.32 });
    for (const side of [-1, 1]) {
      const crane = new THREE.Group();
      crane.position.set(side * (halfX + 14), -0.45, side * 16);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 30, 2.6), craneMat);
      tower.position.y = 15;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(36, 1.6, 2.0), craneMat);
      boom.position.set(-side * 10, 29, 0);
      const cabin = new THREE.Mesh(
        makeBeveledBox(4.0, 3.4, 4.0, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
      );
      cabin.position.set(0, 25, 0);
      crane.add(tower, boom, cabin);
      ctx.mapGroup.add(crane);
    }
  }
}
