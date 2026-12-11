import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  collidesWithBlocks,
  getBarrelId,
  getMapBarrels,
  getMapDef,
  getSupportHeightAt,
  type GameMapDef,
} from '../shared/maps';
import { GRENADES, SKINS, WEAPONS } from '../shared/weapons';
import type {
  BarrelState,
  GrenadeEntity,
  GrenadeId,
  LoadoutSlot,
  MapId,
  MeleeStyle,
  OperatorAppearance,
  PlayerSnapshot,
  SkinId,
  Team,
  Vec3,
  WeaponId,
} from '../shared/types';
import { AudioEngine } from './AudioEngine';
import {
  createFloorTexture,
  createLinearBumpTexture,
  createSkinTexture,
  createSkyTexture,
  makeBeveledBox,
} from './models/ProceduralTextures';
import {
  createBlenderGrenadeMesh,
  createBlenderWeaponMesh,
  createMeleeWeaponMesh,
  type WeaponMaterialsCache,
} from './models/WeaponModels';
import {
  createBlenderOperatorRig,
  drawOperatorNameSprite,
  getAppearanceKey,
  type OperatorRig,
} from './models/OperatorModel';
import {
  buildArenaPerimeterAndSurroundings,
  buildBlenderMapBlock,
  type BarrelVisualRef,
} from './models/MapPropModels';

export interface EngineCallbacks {
  onHudUpdate: (hud: {
    ammo: number;
    magSize: number;
    reloading: boolean;
    ads: boolean;
    sprinting: boolean;
    crouching: boolean;
    sliding: boolean;
    spread: number;
    pointerLocked: boolean;
    grenadeCooldownPct: number;
    lootChestNearby: boolean;
  }) => void;
  onPlayerStateSend: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    sliding: boolean;
    sprinting: boolean;
    ads: boolean;
    weaponId: WeaponId;
    skinId: SkinId;
  }) => void;
  onShootSend: (payload: {
    origin: Vec3;
    dir: Vec3;
    weaponId: WeaponId;
    hitTargetId?: string;
    hitBarrelId?: string;
    headshot?: boolean;
    hitPoint?: Vec3;
    heavyMelee?: boolean;
    thrownMelee?: boolean;
  }) => void;
  onGrenadeSend: (payload: {
    grenadeId: GrenadeId;
    origin: Vec3;
    velocity: Vec3;
  }) => void;
  onSlotSwitch?: (slot: LoadoutSlot) => void;
  onToggleChat?: () => void;
  onToggleScoreboard?: (held: boolean) => void;
  onToggleLoadout?: () => void;
  onPttChange?: (held: boolean) => void;
  onWebGLContextLost?: () => void;
  onLootChestOpen?: () => void;
}

interface TracerEffect {
  line: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel?: THREE.Vector3;
  gravity: number;
  life: number;
  maxLife: number;
  growRate?: number;
  bounce?: boolean;
  startOpacity?: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  startScale?: number;
  riseSpeed?: number;
}

interface BlastFlashLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  startIntensity: number;
}

interface FadeDecal {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startOpacity: number;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface GrenadeVisual {
  group: THREE.Group;
  ledMat?: THREE.MeshStandardMaterial;
  dangerRing?: THREE.Mesh;
  flames?: THREE.Mesh[];
  smokePuffs?: THREE.Mesh[];
  empRings?: THREE.Mesh[];
  empArcs?: THREE.Line[];
  lastServerPos: THREE.Vector3;
  vel: THREE.Vector3;
  detonateAt: number;
  detonated: boolean;
  type: GrenadeId;
  isMini?: boolean;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _dir = new THREE.Vector3();

const DEFAULT_SHOWCASE_APPEARANCE: OperatorAppearance = {
  outfit: 'swat',
  helmet: 'tactical',
  visor: 'none',
  armor: 'specops',
  backpack: 'assault',
  meleeStyle: 'tactical',
  armorColor: '#4b5542',
  glowColor: '#22d3ee',
};

export class ThreeEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private lowPerformanceMode = false;
  private clock = new THREE.Clock();
  private frameId = 0;
  private lastLowPerformanceFrameAt = 0;
  private lastAmbientUpdateAt = 0;
  private performanceCheckStartedAt = 0;
  private previousPerformanceFrameAt = 0;
  private slowFrameStreak = 0;
  private disposed = false;

  // Lighting & Sky & Atmospheric Particles
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private muzzleLight!: THREE.PointLight;
  private muzzleLightTimer = 0;
  private skyDome!: THREE.Mesh;
  private ambientParticles: THREE.Points | null = null;
  private ambientParticleTex: THREE.CanvasTexture | null = null;

  // Shared Procedural Bump Maps
  private weaponMatsCache: WeaponMaterialsCache;
  private concreteBump: THREE.Texture;

  // Map meshes & barrels
  private mapGroup = new THREE.Group();
  private animatedProps: THREE.Object3D[] = [];
  private currentMapId: MapId = 'cargo_dock';
  private mapDef: GameMapDef = getMapDef('cargo_dock');
  private mapRaycastTargets: THREE.Object3D[] = [];
  private barrelRefs = new Map<string, BarrelVisualRef>();
  private intactBarrelIds = new Set<string>();
  private lootChestGroup: THREE.Group | null = null;
  private lootChestState: { x: number; y: number; z: number; opened: boolean } | null = null;
  private proceduralTextures: THREE.Texture[] = [];
  private skinTextureCache = new Map<string, THREE.CanvasTexture>();

  // Mode & Showcase
  private mode: 'title' | 'playing' = 'title';
  private showcaseFocus: 'lobby' | 'customizer' = 'lobby';
  private titleOrbitAngle = 0.55;
  private showcaseGroup = new THREE.Group();
  private showcaseRig: OperatorRig | null = null;
  private showcasePos = new THREE.Vector3(0, 0, 12);
  private showcaseWeapon: WeaponId = 'ar';
  private showcaseSkin: SkinId = 'default';
  private showcaseAppearance: OperatorAppearance = { ...DEFAULT_SHOWCASE_APPEARANCE };

  // Local player physics + Slide
  private pos = new THREE.Vector3(-24, 0, 0);
  private vel = new THREE.Vector3();
  private yaw = -Math.PI / 2;
  private pitch = 0;
  private swayX = 0;
  private swayY = 0;
  private grounded = true;
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private eyeHeight = 1.64;
  private cameraDip = 0;
  private strafeRoll = 0;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new THREE.Vector2(0, -1);
  private slideDustTimer = 0;
  private localTeam: Team = 'A';
  private localAlive = true;
  private localPlayerId = '';
  private sensitivity = 1.0;

  // Weapon & viewmodel + Grenade Throw hand
  private viewModelRoot = new THREE.Group();
  private leftArmGroup = new THREE.Group();
  private rightArmGroup = new THREE.Group();
  private grenadeHandGroup = new THREE.Group();
  private throwAnimTimer = 0;
  private weaponModels = new Map<WeaponId, THREE.Group>();
  private muzzleFlashMesh!: THREE.Group;
  private muzzleFlashTimer = 0;
  private currentWeapon: WeaponId = 'ar';
  private currentSkin: SkinId = 'default';
  private currentGrenade: GrenadeId = 'frag';
  private currentMeleeStyle: MeleeStyle = 'tactical';
  private ammoMap: Record<WeaponId, number> = {
    ar: WEAPONS.ar.magSize,
    burst_rifle: WEAPONS.burst_rifle.magSize,
    smg: WEAPONS.smg.magSize,
    lmg: WEAPONS.lmg.magSize,
    vector_9: WEAPONS.vector_9.magSize,
    eclipse_x: WEAPONS.eclipse_x.magSize,
    shotgun: WEAPONS.shotgun.magSize,
    auto_shotgun: WEAPONS.auto_shotgun.magSize,
    sniper: WEAPONS.sniper.magSize,
    arctic_sniper: WEAPONS.arctic_sniper.magSize,
    nova_rifle: WEAPONS.nova_rifle.magSize,
    phase_carbine: WEAPONS.phase_carbine.magSize,
    scorch_lmg: WEAPONS.scorch_lmg.magSize,
    pistol: WEAPONS.pistol.magSize,
    revolver: WEAPONS.revolver.magSize,
    heavy_pistol: WEAPONS.heavy_pistol.magSize,
    pulse_pistol: WEAPONS.pulse_pistol.magSize,
    rail_pistol: WEAPONS.rail_pistol.magSize,
    shock_pistol: WEAPONS.shock_pistol.magSize,
    nova_revolver: WEAPONS.nova_revolver.magSize,
    meteor_pistol: WEAPONS.meteor_pistol.magSize,
    knife: 1,
  };
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private lastGrenadeAt = -10;
  private slowUntil = 0;
  private recoilOffset = 0;
  private recoilRot = 0;
  private slideRecipTimer = 0;
  private pumpAnimTimer = 0;
  private beltAnimTimer = 0;
  private revolverCylinderTarget = 0;
  private revolverCylinderAngle = 0;
  private drawTimer = 0;
  private meleeSwingTimer = 0;
  private meleeHeavySwing = false;
  private meleeHoldStartedAt = 0;
  private inspectTimer = 0;
  private cameraShake = 0;
  private adsBlend = 0;
  private walkBobTime = 0;
  private footstepTimer = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchFire = false;
  private touchAds = false;
  private touchAimPointerId: number | null = null;
  private touchAimLastX = 0;
  private touchAimLastY = 0;
  private uiModalOpen = false;

  // Networking & VFX
  private remoteRigs = new Map<string, OperatorRig>();
  private tracers: TracerEffect[] = [];
  private sparks: SparkParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private blastLights: BlastFlashLight[] = [];
  private fadeDecals: FadeDecal[] = [];
  private shells: ShellCasing[] = [];
  private tracerGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 6);
  private sparkGeo = new THREE.OctahedronGeometry(0.075, 0);
  private smokePuffGeo = new THREE.DodecahedronGeometry(0.55, 1);
  private shardGeo = makeBeveledBox(0.18, 0.09, 0.16, 0.025);
  private lidGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.045, 16);
  private ringGeo = new THREE.TorusGeometry(1.0, 0.065, 8, 32);
  private craterGeo = new THREE.CircleGeometry(1.0, 24);
  private shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.042, 6);
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.22 });
  private grenadeVisuals = new Map<string, GrenadeVisual>();
  private raycaster = new THREE.Raycaster();
  private lastNetSendAt = 0;
  private lastHudSendAt = 0;

  // Bound listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onBlurBound: () => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: (e: TouchEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.tracerGeo.rotateX(Math.PI / 2);
    this.ringGeo.rotateX(Math.PI / 2);
    this.craterGeo.rotateX(-Math.PI / 2);

    const probe = document.createElement('canvas').getContext('webgl2');
    const rendererInfo = probe?.getExtension('WEBGL_debug_renderer_info');
    const rendererParam = rendererInfo ? rendererInfo.UNMASKED_RENDERER_WEBGL : probe?.RENDERER;
    const gpu = probe && rendererParam ? String(probe.getParameter(rendererParam)) : '';
    this.isSoftwareGl = !probe || /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    this.lowPerformanceMode =
      this.isSoftwareGl ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
      window.matchMedia('(pointer: coarse)').matches ||
      /Intel.*(?:UHD|HD Graphics)/i.test(gpu);
    probe?.getExtension('WEBGL_lose_context')?.loseContext();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.lowPerformanceMode,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.lowPerformanceMode ? 0.72 : 1.0)
    );
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.lowPerformanceMode;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.();
    });

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.weaponMatsCache = {
      metalBump: createLinearBumpTexture('metal'),
      gripBump: createLinearBumpTexture('stipple'),
    };
    this.concreteBump = createLinearBumpTexture('concrete');

    this.camera = new THREE.PerspectiveCamera(76, initW / initH, 0.05, 420);
    this.scene.add(this.camera);

    // 3-Point Esports Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbfe3ff, 0x2a3342, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.45);
    this.sunLight.position.set(45, 68, 36);
    this.sunLight.castShadow = !this.lowPerformanceMode;
    const shadowMapSize = this.lowPerformanceMode ? 512 : 640;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 190;
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.58);
    this.rimLight.position.set(-42, 28, -36);
    this.scene.add(this.rimLight);

    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(310, 28, 18),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyDome);

    this.muzzleLight = new THREE.PointLight(0xfbbf24, 0, 14, 2);
    this.camera.add(this.muzzleLight);
    this.muzzleLight.position.set(0.22, -0.14, -0.85);

    this.camera.add(this.viewModelRoot);
    this.camera.add(this.grenadeHandGroup);
    this.buildViewModels();

    this.scene.add(this.mapGroup);
    this.scene.add(this.showcaseGroup);
    this.loadMap('cargo_dock');

    if (!this.lowPerformanceMode) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(initW / 2), Math.floor(initH / 2)),
        0.38,
        0.32,
        0.92
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onBlurBound = this.handleWindowBlur.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onTouchStartBound = (e: TouchEvent) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e: TouchEvent) => this.handleTouchMove(e);
    this.onTouchEndBound = (e: TouchEvent) => this.handleTouchEnd(e);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    this.renderer.domElement.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    this.renderer.domElement.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.renderer.domElement.addEventListener('touchend', this.onTouchEndBound);

    this.clock.start();
    this.tick();
  }

  public setMode(mode: 'title' | 'playing') {
    this.mode = mode;
    this.viewModelRoot.visible = mode === 'playing' && this.localAlive;
    this.showcaseGroup.visible = mode === 'title';
    if (mode === 'title') {
      this.exitPointerLock();
      this.clearRemoteRigs();
      this.clearGrenades();
      this.rebuildShowcase();
    }
  }

  public setTouchMovement(x: number, z: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setTouchFire(held: boolean) {
    this.touchFire = held;
    if (held && !WEAPONS[this.currentWeapon].auto) this.tryShoot(false);
  }

  public setTouchAds(held: boolean) {
    this.touchAds = held;
  }

  public setTouchJump() {
    if (this.localAlive && !this.uiModalOpen) this.jumpBufferTimer = 0.14;
  }

  public setTouchCrouch(held: boolean) {
    if (held) this.keys.add('ControlLeft');
    else this.keys.delete('ControlLeft');
  }

  public setShowcaseFocus(focus: 'lobby' | 'customizer') {
    this.showcaseFocus = focus;
  }

  public setShowcaseLoadout(weaponId: WeaponId, skinId: SkinId, appearance?: OperatorAppearance) {
    const nextApp = appearance ?? this.showcaseAppearance;
    const appChanged = getAppearanceKey(nextApp, 'A') !== getAppearanceKey(this.showcaseAppearance, 'A');
    if (
      this.showcaseWeapon === weaponId &&
      this.showcaseSkin === skinId &&
      !appChanged &&
      this.showcaseRig
    ) {
      return;
    }
    this.showcaseWeapon = weaponId;
    this.showcaseSkin = skinId;
    this.showcaseAppearance = { ...nextApp };
    if (this.mode === 'title') {
      this.rebuildShowcase();
    }
  }

  public setUiModalOpen(open: boolean) {
    this.uiModalOpen = open;
    if (open) {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.touchFire = false;
      this.touchAds = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.exitPointerLock();
    }
  }

  public requestPointerLock() {
    if (this.mode !== 'playing' || this.uiModalOpen) return;
    if (document.pointerLockElement !== this.renderer.domElement) {
      try {
        Promise.resolve(this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void>).catch(() => {});
      } catch {
        // Ignore browser pointer-lock rejection when user presses Esc rapidly
      }
    }
  }

  public exitPointerLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public setLocalIdentity(playerId: string, team: Team, spawn?: Vec3) {
    this.localPlayerId = playerId;
    this.localTeam = team;
    if (spawn) {
      this.pos.set(spawn.x, spawn.y, spawn.z);
      this.vel.set(0, 0, 0);
      this.yaw = team === 'A' ? -Math.PI / 2 : Math.PI / 2;
      this.pitch = 0;
    }
  }

  public setLocalAlive(alive: boolean, spawn?: Vec3) {
    if (this.localAlive && !alive) {
      this.spawnDeathEffect(this.pos, this.localTeam, false);
    }
    this.localAlive = alive;
    if (alive && spawn) {
      this.pos.set(spawn.x, spawn.y, spawn.z);
      this.vel.set(0, 0, 0);
      this.slideTimer = 0;
      (Object.keys(this.ammoMap) as WeaponId[]).forEach((w) => {
        this.ammoMap[w] = WEAPONS[w].magSize;
      });
      this.reloading = false;
    }
    this.viewModelRoot.visible = this.mode === 'playing' && alive;
  }

  public syncLootChest(chest?: { x: number; y: number; z: number; opened: boolean }) {
    this.lootChestState = chest ? { ...chest } : null;
    if (!this.lootChestGroup) return;
    this.lootChestGroup.visible = Boolean(chest);
    this.lootChestGroup.rotation.z = chest?.opened ? -Math.PI / 2.2 : 0;
    this.lootChestGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.userData.isChestGlow) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = chest?.opened ? 0.15 : 1.8;
      }
    });
  }

  public setLoadout(
    weaponId: WeaponId,
    skinId: SkinId,
    grenadeId: GrenadeId,
    meleeStyle?: MeleeStyle
  ) {
    const weaponChanged = this.currentWeapon !== weaponId;
    const skinChanged = this.currentSkin !== skinId;
    const grenadeChanged = this.currentGrenade !== grenadeId;
    const nextMelee = meleeStyle ?? this.currentMeleeStyle;
    const meleeChanged = nextMelee !== this.currentMeleeStyle;
    this.currentWeapon = weaponId;
    this.currentSkin = skinId;
    this.currentGrenade = grenadeId;
    this.currentMeleeStyle = nextMelee;
    if (weaponChanged) {
      this.reloading = false;
      this.adsBlend = 0;
      this.drawTimer = 0.24;
      this.meleeSwingTimer = 0;
      this.inspectTimer = 0;
      this.slideRecipTimer = 0;
      this.pumpAnimTimer = 0;
      this.beltAnimTimer = 0;
      if (this.mode === 'playing') {
        AudioEngine.playWeaponDraw();
      }
    }
    if (meleeChanged) {
      const oldKnife = this.weaponModels.get('knife');
      if (oldKnife) {
        this.viewModelRoot.remove(oldKnife);
        oldKnife.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
      }
      const nextKnife = createMeleeWeaponMesh(nextMelee, this.weaponMatsCache);
      nextKnife.scale.setScalar(1.35);
      nextKnife.visible = this.currentWeapon === 'knife';
      this.weaponModels.set('knife', nextKnife);
      this.viewModelRoot.add(nextKnife);
    }
    if (skinChanged || weaponChanged || meleeChanged) {
      this.applySkinToViewModels(skinId);
    }
    if (grenadeChanged) {
      this.rebuildGrenadeHandMesh();
    }
    for (const [id, grp] of this.weaponModels.entries()) {
      grp.visible = id === weaponId;
    }
    const isOneHanded =
      weaponId === 'pistol' ||
      weaponId === 'revolver' ||
      weaponId === 'heavy_pistol' ||
      weaponId === 'pulse_pistol' ||
      weaponId === 'rail_pistol' ||
      weaponId === 'shock_pistol' ||
      weaponId === 'nova_revolver' ||
      weaponId === 'meteor_pistol' ||
      weaponId === 'knife';
    this.leftArmGroup.visible = weaponId !== 'knife';
    if (isOneHanded) {
      this.leftArmGroup.position.set(-0.07, -0.22, 0.08);
      this.leftArmGroup.rotation.set(0.18, 0.26, 0.12);
    } else {
      this.leftArmGroup.position.set(-0.16, -0.17, -0.02);
      this.leftArmGroup.rotation.set(0.24, 0.56, 0.05);
    }
  }

  public setSensitivity(sens: number) {
    this.sensitivity = Math.max(0.25, Math.min(3, sens));
  }

  public triggerDamageShake() {
    this.cameraShake = Math.min(0.22, this.cameraShake + 0.09);
  }

  public triggerSlow(durationMs: number) {
    this.slowUntil = Math.max(this.slowUntil, performance.now() + durationMs);
  }

  public syncBarrels(barrels?: BarrelState[]) {
    if (!barrels) return;
    const prevIntact = new Set(this.intactBarrelIds);
    this.intactBarrelIds.clear();
    for (const b of barrels) {
      if (b.intact) this.intactBarrelIds.add(b.id);
      const ref = this.barrelRefs.get(b.id);
      if (ref) {
        const justRespawned = !prevIntact.has(b.id) && b.intact && !ref.group.visible;
        ref.group.visible = b.intact;
        if (justRespawned) {
          ref.respawnAnim = 0.01;
          ref.heatLevel = 0;
          ref.hitShakeTimer = 0;
          ref.drumMat.emissive.setHex(0x000000);
          ref.drumMat.emissiveIntensity = 0;
        }
      }
    }
  }

  public triggerBarrelHit(barrelId: string, hpPct: number, hitPoint?: Vec3) {
    const ref = this.barrelRefs.get(barrelId);
    if (!ref || !ref.group.visible) return;
    ref.hitShakeTimer = 0.24;
    ref.heatLevel = Math.min(1, 1 - hpPct);
    ref.drumMat.emissive.setHex(0xef4444);
    ref.drumMat.emissiveIntensity = 0.35 + ref.heatLevel * 1.45;
    if (hitPoint) {
      this.spawnImpactSparks(hitPoint, false);
    }
    // Hissing hot smoke puffs from punctured drum
    const wp = _vec3A;
    ref.group.getWorldPosition(wp);
    for (let i = 0; i < 4; i++) {
      const smoke = new THREE.Mesh(
        this.smokePuffGeo,
        new THREE.MeshStandardMaterial({
          color: i === 0 ? 0xfb923c : 0x334155,
          roughness: 1,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      smoke.scale.setScalar(0.28);
      smoke.position.set(wp.x + (Math.random() - 0.5) * 0.4, wp.y + 0.85, wp.z + (Math.random() - 0.5) * 0.4);
      this.scene.add(smoke);
      this.sparks.push({
        mesh: smoke,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4),
        gravity: -1.8,
        life: 0.55,
        maxLife: 0.55,
        growRate: 1.5,
      });
    }
  }

  private spawnBlastLight(pos: Vec3, colorHex: number, intensity: number, distance: number, duration: number) {
    const light = new THREE.PointLight(colorHex, intensity, distance, 1.8);
    light.position.set(pos.x, pos.y + 1.1, pos.z);
    this.scene.add(light);
    this.blastLights.push({ light, life: duration, maxLife: duration, startIntensity: intensity });
  }

  private spawnCraterDecal(pos: Vec3, radius: number, duration = 4.6) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const crater = new THREE.Mesh(this.craterGeo, mat);
    crater.position.set(pos.x, pos.y + 0.035, pos.z);
    crater.scale.setScalar(radius);
    this.scene.add(crater);
    this.fadeDecals.push({ mesh: crater, life: duration, maxLife: duration, startOpacity: 0.82 });
  }

  public triggerBarrelExplosion(pos: Vec3) {
    const dist = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
    const vol = Math.max(0.18, 1 - dist / 80);
    AudioEngine.playBarrelExplosion(vol);
    if (dist < 18) {
      this.cameraShake = Math.min(0.32, this.cameraShake + (1 - dist / 18) * 0.24);
    }

    // 1. Intense dynamic PointLight flash + floor blast crater
    this.spawnBlastLight(pos, 0xff7b1c, 16, 22, 0.42);
    this.spawnCraterDecal(pos, 3.1, 5.0);

    // 2. Multi-stage white-hot plasma core -> orange fireball
    const coreFlash = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.98 })
    );
    coreFlash.position.set(pos.x, pos.y + 0.85, pos.z);
    this.scene.add(coreFlash);
    this.shockwaves.push({ mesh: coreFlash, life: 0.22, maxLife: 0.22, maxScale: 1.9, startScale: 0.5 });

    const fireball = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 16, 14),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 })
    );
    fireball.position.set(pos.x, pos.y + 0.95, pos.z);
    this.scene.add(fireball);
    this.shockwaves.push({
      mesh: fireball,
      life: 0.42,
      maxLife: 0.42,
      maxScale: 2.35,
      startScale: 0.4,
      riseSpeed: 2.2,
    });

    // 3. Double expanding shockwave rings (ground + tilted air blast)
    for (let r = 0; r < 2; r++) {
      const wave = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({
          color: r === 0 ? 0xfacc15 : 0xfb923c,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
        })
      );
      wave.position.set(pos.x, pos.y + 0.16 + r * 0.4, pos.z);
      if (r === 1) wave.rotation.set(0.32, 0.5, 0.18);
      wave.scale.setScalar(0.4);
      this.scene.add(wave);
      this.shockwaves.push({ mesh: wave, life: 0.52 + r * 0.1, maxLife: 0.52 + r * 0.1, maxScale: 8.2 });
    }

    // 4. Rising mushroom cloud smoke puffs
    for (let i = 0; i < 10; i++) {
      const puff = new THREE.Mesh(
        this.smokePuffGeo,
        new THREE.MeshStandardMaterial({
          color: i < 3 ? 0xfb923c : i % 2 === 0 ? 0x1f2937 : 0x334155,
          emissive: i < 3 ? 0xea580c : 0x000000,
          emissiveIntensity: i < 3 ? 0.65 : 0,
          roughness: 1,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      puff.scale.setScalar(0.8 + (i % 3) * 0.35);
      puff.position.set(
        pos.x + (Math.random() - 0.5) * 1.6,
        pos.y + 0.7 + Math.random() * 0.9,
        pos.z + (Math.random() - 0.5) * 1.6
      );
      this.scene.add(puff);
      this.sparks.push({
        mesh: puff,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 3.8 + Math.random() * 3.4, (Math.random() - 0.5) * 2.4),
        rotVel: new THREE.Vector3(Math.random() * 2, Math.random() * 2, Math.random() * 2),
        gravity: -1.4,
        life: 1.45 + Math.random() * 0.65,
        maxLife: 2.1,
        growRate: 2.4,
        startOpacity: 0.86,
      });
    }

    // 5. Flying Barrel Top Lid + Torn Steel Shards + Glowing Bouncing Embers
    const lid = new THREE.Mesh(
      this.lidGeo,
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.3, transparent: true, opacity: 1 })
    );
    lid.position.set(pos.x, pos.y + 1.25, pos.z);
    this.scene.add(lid);
    this.sparks.push({
      mesh: lid,
      vel: new THREE.Vector3((Math.random() - 0.5) * 5.2, 12.5, (Math.random() - 0.5) * 5.2),
      rotVel: new THREE.Vector3(11, 7, 13),
      gravity: 19,
      life: 1.65,
      maxLife: 1.65,
      bounce: true,
    });

    for (let i = 0; i < 28; i++) {
      const isShard = i < 8;
      const mat = new THREE.MeshBasicMaterial({
        color: isShard ? 0xdc2626 : i % 2 === 0 ? 0xfef08a : 0xf97316,
        transparent: true,
        opacity: 0.98,
      });
      const mesh = new THREE.Mesh(isShard ? this.shardGeo : this.sparkGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.72, pos.z);
      this.scene.add(mesh);
      const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 5.2 + Math.random() * 10.5;
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.8 + Math.random() * 7.8, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(Math.random() * 16, Math.random() * 16, Math.random() * 16),
        gravity: 20,
        life: 0.85 + Math.random() * 0.5,
        maxLife: 1.35,
        bounce: true,
      });
    }
  }

  private findShowcaseSpot(): THREE.Vector3 {
    const candidates: [number, number][] = [
      [0, 18],
      [-14, 14],
      [14, -14],
      [0, -18],
      [-18, 0],
    ];
    for (const [cx, cz] of candidates) {
      if (!collidesWithBlocks(cx, 0.2, cz, 1.4, 2.0, this.currentMapId)) {
        const y = getSupportHeightAt(cx, cz, 6, this.currentMapId);
        return new THREE.Vector3(cx, y, cz);
      }
    }
    return new THREE.Vector3(0, getSupportHeightAt(0, 0, 8, this.currentMapId), 0);
  }

  private rebuildShowcase() {
    while (this.showcaseGroup.children.length > 0) {
      const ch = this.showcaseGroup.children[0];
      this.showcaseGroup.remove(ch);
      ch.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    if (this.showcaseRig) {
      this.showcaseRig.hpBarTex.dispose();
      this.showcaseRig = null;
    }

    this.showcasePos = this.findShowcaseSpot();
    const theme = this.mapDef.theme;
    const pedGroup = new THREE.Group();
    pedGroup.position.copy(this.showcasePos);

    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 2.15, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.78, roughness: 0.25 })
    );
    baseDisc.position.y = 0.13;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.05, 8, 28),
      new THREE.MeshStandardMaterial({
        color: this.showcaseAppearance.glowColor || theme.accentColor,
        emissive: this.showcaseAppearance.glowColor || theme.accentColor,
        emissiveIntensity: 1.5,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.26;
    pedGroup.add(baseDisc, ring);
    this.showcaseGroup.add(pedGroup);

    const mockSnapshot: PlayerSnapshot = {
      id: 'showcase',
      name: 'OPERADOR',
      team: 'A',
      isBot: false,
      x: this.showcasePos.x,
      y: this.showcasePos.y + 0.26,
      z: this.showcasePos.z,
      yaw: 0.2,
      pitch: 0,
      crouching: false,
      sprinting: false,
      ads: false,
      hp: 100,
      maxHp: 100,
      alive: true,
      weaponId: this.showcaseWeapon,
      skinId: this.showcaseSkin,
      appearance: this.showcaseAppearance,
      kills: 0,
      deaths: 0,
    };

    const rig = createBlenderOperatorRig(mockSnapshot, {
      scene: this.scene,
      castShadows: !this.lowPerformanceMode,
      addToScene: false,
      weaponMats: this.weaponMatsCache,
    });
    rig.nameSprite.visible = false;
    this.applySkinToObject(rig.heldWeaponAnchor, this.showcaseSkin);
    this.showcaseGroup.add(rig.group);
    this.showcaseRig = rig;
  }

  private getSkinTexture(skinId: SkinId): THREE.CanvasTexture {
    const existing = this.skinTextureCache.get(skinId);
    if (existing) return existing;
    const maxAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.lowPerformanceMode ? 2 : 8
    );
    const tex = createSkinTexture(skinId, maxAniso);
    this.skinTextureCache.set(skinId, tex);
    return tex;
  }

  public loadMap(mapId: MapId) {
    if (this.currentMapId === mapId && this.mapGroup.children.length > 0) return;
    this.currentMapId = mapId;
    this.mapDef = getMapDef(mapId);
    this.animatedProps = [];
    this.mapRaycastTargets = [];
    this.barrelRefs.clear();
    this.intactBarrelIds.clear();
    this.lootChestGroup = null;
    this.lootChestState = null;
    for (const { id } of getMapBarrels(mapId)) {
      this.intactBarrelIds.add(id);
    }

    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      this.mapGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
    this.proceduralTextures.forEach((t) => t.dispose());
    this.proceduralTextures = [];

    if (this.ambientParticles) {
      this.scene.remove(this.ambientParticles);
      this.ambientParticles.geometry.dispose();
      (this.ambientParticles.material as THREE.Material).dispose();
      this.ambientParticles = null;
    }
    if (this.ambientParticleTex) {
      this.ambientParticleTex.dispose();
      this.ambientParticleTex = null;
    }
    for (let i = this.blastLights.length - 1; i >= 0; i--) {
      this.scene.remove(this.blastLights[i].light);
    }
    this.blastLights = [];
    for (let i = this.fadeDecals.length - 1; i >= 0; i--) {
      this.scene.remove(this.fadeDecals[i].mesh);
      (this.fadeDecals[i].mesh.material as THREE.Material).dispose();
    }
    this.fadeDecals = [];

    const theme = this.mapDef.theme;
    this.scene.background = new THREE.Color(theme.skyHorizon);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    this.hemiLight.color.setHex(theme.ambientSky);
    this.hemiLight.groundColor.setHex(theme.ambientGround);
    this.sunLight.color.setHex(theme.sunColor);
    this.sunLight.intensity = Math.min(1.45, theme.sunIntensity);

    const skyTex = createSkyTexture(theme);
    this.proceduralTextures.push(skyTex);
    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = skyTex;
    skyMat.needsUpdate = true;

    const { halfX, halfZ } = this.mapDef.bounds;
    const maxAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.lowPerformanceMode ? 2 : 8
    );
    const floorTex = createFloorTexture(theme.groundColor, theme.groundAccent, theme.surroundKind, maxAniso);
    this.proceduralTextures.push(floorTex);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: theme.surroundKind === 'grid' || theme.surroundKind === 'reactor' ? 0.28 : 0.82,
      metalness: theme.surroundKind === 'grid' ? 0.35 : 0.1,
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(halfX * 2, halfZ * 2), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = !this.lowPerformanceMode;
    this.mapGroup.add(floorMesh);
    this.mapRaycastTargets.push(floorMesh);

    for (const [teamIdx, xPos, col] of [
      [0, -halfX + 8, 0x06b6d4],
      [1, halfX - 8, 0xf97316],
    ] as [number, number, number][]) {
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 28),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.28,
          roughness: 0.45,
          transparent: true,
          opacity: 0.22,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(xPos, 0.02 + teamIdx * 0.002, 0);
      this.mapGroup.add(pad);
    }

    const ctx = {
      mapGroup: this.mapGroup,
      animatedProps: this.animatedProps,
      mapRaycastTargets: this.mapRaycastTargets,
      barrelRefs: this.barrelRefs,
      proceduralTextures: this.proceduralTextures,
      lowPerformanceMode: this.lowPerformanceMode,
      maxAniso,
      concreteBump: this.concreteBump,
    };

    buildArenaPerimeterAndSurroundings(halfX, halfZ, theme, ctx);
    this.mapDef.blocks.forEach((b, idx) => {
      buildBlenderMapBlock(b, theme, ctx, b.kind === 'barrel' ? getBarrelId(idx) : undefined);
    });

    if (this.mapDef.lootChest) {
      const chest = new THREE.Group();
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x4c1d95,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.38,
        metalness: 0.78,
        roughness: 0.24,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        metalness: 0.9,
        roughness: 0.18,
      });
      const base = new THREE.Mesh(makeBeveledBox(1.45, 0.68, 0.82, 0.12), baseMat);
      base.position.y = 0.38;
      const lid = new THREE.Mesh(makeBeveledBox(1.48, 0.34, 0.84, 0.13), baseMat);
      lid.position.y = 0.88;
      lid.userData.isChestLid = true;
      const trim = new THREE.Mesh(makeBeveledBox(1.52, 0.08, 0.88, 0.03), trimMat);
      trim.position.y = 0.73;
      trim.userData.isChestGlow = true;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), trimMat);
      rune.position.set(0, 0.73, -0.46);
      rune.userData.isChestGlow = true;
      chest.add(base, lid, trim, rune);
      chest.position.set(this.mapDef.lootChest.x, this.mapDef.lootChest.y, this.mapDef.lootChest.z);
      chest.rotation.y = Math.PI / 4;
      this.mapGroup.add(chest);
      this.lootChestGroup = chest;
    }

    this.rebuildAmbientParticles(halfX, halfZ, theme);

    if (this.mode === 'title') {
      this.rebuildShowcase();
    }
  }

  private rebuildAmbientParticles(halfX: number, halfZ: number, theme: GameMapDef['theme']) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.ambientParticleTex = tex;

    const count = this.lowPerformanceMode ? 90 : 220;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count * 3);
    const kind = theme.surroundKind;
    const isRising = kind === 'reactor' || kind === 'grid';
    const particleColor =
      kind === 'snow'
        ? 0xf1f5f9
        : kind === 'reactor'
          ? 0xf97316
          : kind === 'grid'
            ? 0x22d3ee
            : kind === 'jungle'
              ? 0xa3e635
              : 0xfde68a;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * halfX * 2.1;
      positions[i * 3 + 1] = 0.5 + Math.random() * 17;
      positions[i * 3 + 2] = (Math.random() - 0.5) * halfZ * 2.1;

      speeds[i * 3] = (Math.random() - 0.5) * (kind === 'snow' ? 1.4 : 0.9);
      speeds[i * 3 + 1] = isRising
        ? 0.9 + Math.random() * 1.4
        : kind === 'snow'
          ? -(1.2 + Math.random() * 1.4)
          : (Math.random() - 0.5) * 0.35;
      speeds[i * 3 + 2] = (Math.random() - 0.5) * (kind === 'snow' ? 1.4 : 0.9);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: kind === 'snow' ? 0.34 : 0.24,
      map: tex,
      color: particleColor,
      transparent: true,
      opacity: kind === 'reactor' || kind === 'grid' ? 0.72 : 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData = { speeds, halfX, halfZ, isRising };
    this.ambientParticles = pts;
    this.scene.add(pts);
  }

  private buildViewModels() {
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.18 });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.52,
      metalness: 0.25,
      bumpMap: this.weaponMatsCache.gripBump,
      bumpScale: 0.005,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
    const watchMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.2 });

    // Right arm + gloved hand + tactical wrist watch
    const rForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.26, 6, 12), sleeveMat);
    rForearm.rotation.x = Math.PI / 2;
    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), cuffMat);
    rCuff.rotation.x = Math.PI / 2;
    rCuff.position.z = -0.11;
    const rPalm = new THREE.Mesh(makeBeveledBox(0.072, 0.068, 0.088, 0.014), gloveMat);
    rPalm.position.set(-0.01, 0.005, -0.17);
    const rKnuckle = new THREE.Mesh(makeBeveledBox(0.074, 0.024, 0.03, 0.006), cuffMat);
    rKnuckle.position.set(-0.01, 0.032, -0.19);
    const rThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.035, 4, 8), skinMat);
    rThumb.position.set(-0.042, 0.025, -0.17);
    rThumb.rotation.z = 0.6;
    this.rightArmGroup.add(rForearm, rCuff, rPalm, rKnuckle, rThumb);
    this.rightArmGroup.position.set(0.12, -0.15, 0.25);
    this.rightArmGroup.rotation.set(0.18, -0.32, 0);

    // Left arm + tactical smartwatch + support hand
    const lForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 12), sleeveMat);
    lForearm.rotation.x = Math.PI / 2;
    const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.03, 12), cuffMat);
    lCuff.rotation.x = Math.PI / 2;
    lCuff.position.z = -0.12;
    const watch = new THREE.Mesh(makeBeveledBox(0.036, 0.016, 0.036, 0.004), watchMat);
    watch.position.set(0.028, 0.034, -0.12);
    const lPalm = new THREE.Mesh(makeBeveledBox(0.07, 0.062, 0.082, 0.014), gloveMat);
    lPalm.position.set(0.01, 0.01, -0.18);
    this.leftArmGroup.add(lForearm, lCuff, watch, lPalm);
    this.leftArmGroup.position.set(-0.16, -0.17, -0.02);
    this.leftArmGroup.rotation.set(0.24, 0.56, 0.05);

    this.viewModelRoot.add(this.rightArmGroup, this.leftArmGroup);

    this.muzzleFlashMesh = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const planeGeo = new THREE.PlaneGeometry(0.24, 0.24);
    const p1 = new THREE.Mesh(planeGeo, starMat);
    const p2 = new THREE.Mesh(planeGeo, starMat);
    p2.rotation.z = Math.PI / 4;
    const coreFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 })
    );
    coreFlash.scale.set(1.1, 1.1, 2.0);
    this.muzzleFlashMesh.add(p1, p2, coreFlash);
    this.muzzleFlashMesh.position.set(0, 0.02, -0.74);
    this.muzzleFlashMesh.visible = false;
    this.viewModelRoot.add(this.muzzleFlashMesh);

    const allIds = Object.keys(WEAPONS) as WeaponId[];
    allIds.forEach((wId) => {
      const grp = createBlenderWeaponMesh(wId, 1.0, this.weaponMatsCache, this.currentMeleeStyle);
      grp.visible = wId === this.currentWeapon;
      this.weaponModels.set(wId, grp);
      this.viewModelRoot.add(grp);
    });
    this.viewModelRoot.position.set(0.24, -0.22, -0.45);
    this.applySkinToViewModels(this.currentSkin);

    // First-person animated grenade throw hand
    this.grenadeHandGroup.position.set(-0.22, -0.26, -0.42);
    this.grenadeHandGroup.visible = false;
    this.rebuildGrenadeHandMesh();
  }

  private rebuildGrenadeHandMesh() {
    while (this.grenadeHandGroup.children.length > 0) {
      const ch = this.grenadeHandGroup.children[0];
      this.grenadeHandGroup.remove(ch);
      ch.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    }
    const gMesh = createBlenderGrenadeMesh(this.currentGrenade).group;
    gMesh.scale.setScalar(0.85);
    const glove = new THREE.Mesh(
      makeBeveledBox(0.072, 0.068, 0.088, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.25 })
    );
    glove.position.set(0, -0.06, 0.02);
    this.grenadeHandGroup.add(gMesh, glove);
  }

  private applySkinToObject(root: THREE.Object3D, skinId: SkinId) {
    const skin = SKINS[skinId];
    const tex = this.getSkinTexture(skinId);
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && child.userData.skinnable) {
        const mesh = child as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.map = tex;
        mat.color.set('#ffffff');
        mat.metalness = skin.metalness;
        mat.roughness = skin.roughness;
        if (skin.emissive) {
          mat.emissive.set(skin.emissive);
          mat.emissiveIntensity = skin.emissiveIntensity ?? 0.3;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
        mat.needsUpdate = true;
      }
    });
  }

  private applySkinToViewModels(skinId: SkinId) {
    for (const grp of this.weaponModels.values()) {
      this.applySkinToObject(grp, skinId);
    }
  }

  public spawnDeathEffect(pos: Vec3, team: Team, playAudio = true) {
    const teamColor = team === 'A' ? 0x22d3ee : 0xf97316;
    if (playAudio) {
      const dist = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
      const vol = Math.max(0.12, 1 - dist / 65);
      AudioEngine.playDeathBurst(vol);
    }

    // 1. Expanding Neon Energy Shockwave Ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(pos.x, pos.y + 0.16, pos.z);
    ring.scale.setScalar(0.3);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, life: 0.55, maxLife: 0.55, maxScale: 3.4 });

    // 2. Burst of 14 Tumbling Armor Shards & Glowing Sparks
    for (let i = 0; i < 14; i++) {
      const isShard = i % 2 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: isShard ? teamColor : 0xfbbf24,
        emissive: isShard ? teamColor : 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.25,
        metalness: 0.7,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(isShard ? this.shardGeo : this.sparkGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        pos.y + 0.75 + Math.random() * 0.9,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      this.scene.add(mesh);
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.8 + Math.random() * 4.5;
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 3.2 + Math.random() * 4.2, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12),
        gravity: 16,
        life: 0.65 + Math.random() * 0.35,
        maxLife: 1.0,
      });
    }
  }

  public syncRemotePlayers(players: PlayerSnapshot[]) {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.localPlayerId) continue;
      activeIds.add(p.id);
      const nextAppKey = getAppearanceKey(p.appearance, p.team);
      let rig = this.remoteRigs.get(p.id);
      if (!rig || rig.team !== p.team || rig.appearanceKey !== nextAppKey) {
        if (rig) this.disposeRig(p.id, rig);
        rig = createBlenderOperatorRig(p, {
          scene: this.scene,
          castShadows: !this.lowPerformanceMode,
          addToScene: true,
          weaponMats: this.weaponMatsCache,
        });
        this.applySkinToObject(rig.heldWeaponAnchor, p.skinId);
        this.remoteRigs.set(p.id, rig);
      }

      // Detect elimination transition -> trigger 3D death effect!
      if (rig.alive && !p.alive) {
        this.spawnDeathEffect({ x: rig.group.position.x, y: rig.group.position.y, z: rig.group.position.z }, rig.team, true);
      }

      rig.targetPos.set(p.x, p.y, p.z);
      rig.targetYaw = p.yaw;
      rig.targetPitch = p.pitch;
      rig.alive = p.alive;
      rig.crouching = p.crouching;
      rig.sliding = Boolean(p.sliding);
      rig.sprinting = p.sprinting;
      rig.group.visible = p.alive;

      if (rig.heldWeaponId !== p.weaponId || rig.heldSkinId !== p.skinId) {
        rig.heldWeaponId = p.weaponId;
        rig.heldSkinId = p.skinId;
        while (rig.heldWeaponAnchor.children.length > 0) {
          const ch = rig.heldWeaponAnchor.children[0];
          rig.heldWeaponAnchor.remove(ch);
          ch.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              const m = o as THREE.Mesh;
              m.geometry.dispose();
              (m.material as THREE.Material).dispose();
            }
          });
        }
        rig.heldWeaponAnchor.add(
          createBlenderWeaponMesh(
            p.weaponId,
            0.88,
            this.weaponMatsCache,
            p.appearance?.meleeStyle ?? 'tactical'
          )
        );
        this.applySkinToObject(rig.heldWeaponAnchor, p.skinId);
      }

      if (rig.lastDrawnHp !== p.hp || rig.name !== p.name) {
        rig.lastDrawnHp = p.hp;
        rig.name = p.name;
        drawOperatorNameSprite(rig.hpBarCtx, p.name, p.hp, p.team);
        rig.hpBarTex.needsUpdate = true;
      }
    }
    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeRig(id, rig);
      }
    }
  }

  private disposeRig(id: string, rig: OperatorRig) {
    this.scene.remove(rig.group);
    rig.hpBarTex.dispose();
    rig.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      } else if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material.dispose();
      }
    });
    this.remoteRigs.delete(id);
  }

  private clearRemoteRigs() {
    for (const [id, rig] of Array.from(this.remoteRigs.entries())) {
      this.disposeRig(id, rig);
    }
  }

  public syncGrenades(grenades: GrenadeEntity[]) {
    const active = new Set<string>();
    const now = performance.now();
    for (const g of grenades) {
      active.add(g.id);
      let vis = this.grenadeVisuals.get(g.id);
      if (!vis) {
        const built = createBlenderGrenadeMesh(g.type);
        built.group.position.set(g.x, g.y, g.z);
        if (g.isMini) built.group.scale.setScalar(0.65);
        this.scene.add(built.group);

        let dangerRing: THREE.Mesh | undefined;
        if (g.type === 'frag' || g.type === 'cluster' || g.type === 'plasma') {
          const dangerCol = g.type === 'plasma' ? 0x22d3ee : g.type === 'cluster' ? 0xfacc15 : 0xef4444;
          dangerRing = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.62, 24),
            new THREE.MeshBasicMaterial({
              color: dangerCol,
              transparent: true,
              opacity: 0.0,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          dangerRing.rotation.x = -Math.PI / 2;
          dangerRing.position.set(g.x, Math.max(0.04, getSupportHeightAt(g.x, g.z, g.y, this.currentMapId) + 0.04), g.z);
          this.scene.add(dangerRing);
        }

        vis = {
          group: built.group,
          ledMat: built.ledMat,
          dangerRing,
          lastServerPos: new THREE.Vector3(g.x, g.y, g.z),
          vel: new THREE.Vector3(g.vx, g.vy, g.vz),
          detonateAt: now + Math.max(200, g.detonateAt - Date.now()),
          detonated: false,
          type: g.type,
          isMini: g.isMini,
        };
        this.grenadeVisuals.set(g.id, vis);
      }

      if (!g.detonated) {
        vis.lastServerPos.set(g.x, g.y, g.z);
        vis.vel.set(g.vx, g.vy, g.vz);
        const targetPos = _vec3A.set(g.x + g.vx * 0.025, g.y + g.vy * 0.02, g.z + g.vz * 0.025);
        vis.group.position.lerp(targetPos, 0.6);

        const speedHoriz = Math.hypot(g.vx, g.vz);
        vis.group.rotation.x += 0.14 + speedHoriz * 0.015;
        vis.group.rotation.z += 0.11 + speedHoriz * 0.01;

        // Animate internal mechanical parts (gyro rings, pulsing plasma core, cluster pods)
        vis.group.traverse((part) => {
          const axis = part.userData.spinAxis as 'x' | 'y' | 'z' | undefined;
          const spd = part.userData.spinSpeed as number | undefined;
          if (axis && spd) {
            part.rotation[axis] += spd * 0.06;
          }
          if (part.userData.isCore) {
            const s = 0.88 + Math.sin(now * 0.022) * 0.2;
            part.scale.setScalar(s);
          }
          if (part.userData.isPod) {
            part.rotation.y += 0.08;
          }
        });

        // Accelerating fuse LED blink as detonation approaches
        const remainingMs = Math.max(0, vis.detonateAt - now);
        const blinkFreq = remainingMs < 550 ? 0.055 : 0.022;
        if (vis.ledMat) {
          vis.ledMat.emissiveIntensity = Math.sin(now * blinkFreq) > 0 ? 3.2 : 0.25;
        }

        // Ground warning ring near end of fuse
        if (vis.dangerRing) {
          const groundY = getSupportHeightAt(g.x, g.z, g.y, this.currentMapId) + 0.04;
          vis.dangerRing.position.set(g.x, groundY, g.z);
          const warnWindow = remainingMs < 850 ? 1 - remainingMs / 850 : 0;
          const ringMat = vis.dangerRing.material as THREE.MeshBasicMaterial;
          ringMat.opacity = warnWindow * (0.45 + Math.sin(now * 0.04) * 0.25);
          vis.dangerRing.scale.setScalar(1.0 + warnWindow * 1.4);
        }

        // Theme-matched in-flight trail
        if (Math.random() < 0.65) {
          const isSmokeTrail = g.type === 'smoke';
          const trailCol =
            g.type === 'incendiary'
              ? 0xf97316
              : g.type === 'plasma'
                ? 0x22d3ee
                : g.type === 'flash'
                  ? 0xf8fafc
                  : g.type === 'cluster'
                    ? 0xfacc15
                    : g.type === 'frag'
                      ? 0xfb923c
                      : 0xcbd5e1;
          const trailMat = new THREE.MeshBasicMaterial({
            color: trailCol,
            transparent: true,
            opacity: isSmokeTrail ? 0.45 : 0.72,
          });
          const p = new THREE.Mesh(isSmokeTrail ? this.smokePuffGeo : this.sparkGeo, trailMat);
          if (isSmokeTrail) p.scale.setScalar(0.14);
          p.position.set(g.x, g.y, g.z);
          this.scene.add(p);
          this.sparks.push({
            mesh: p,
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.7, (Math.random() - 0.5) * 0.9),
            gravity: isSmokeTrail ? -0.6 : 1.5,
            life: isSmokeTrail ? 0.38 : 0.24,
            maxLife: isSmokeTrail ? 0.38 : 0.24,
            growRate: isSmokeTrail ? 1.1 : undefined,
          });
        }
      } else if (!vis.detonated) {
        vis.detonated = true;
        if (vis.dangerRing) {
          this.scene.remove(vis.dangerRing);
          vis.dangerRing.geometry.dispose();
          (vis.dangerRing.material as THREE.Material).dispose();
          vis.dangerRing = undefined;
        }
        vis.group.scale.setScalar(1);
        vis.group.rotation.set(0, 0, 0);
        vis.group.position.set(g.x, g.y, g.z);
        AudioEngine.playGrenadeDetonate(g.type);

        while (vis.group.children.length > 0) {
          const c = vis.group.children[0];
          vis.group.remove(c);
          c.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              const m = o as THREE.Mesh;
              m.geometry.dispose();
              if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
              else m.material.dispose();
            }
          });
        }

        if (g.type === 'smoke') {
          const puffs: THREE.Mesh[] = [];
          for (let i = 0; i < 22; i++) {
            const smokeMat = new THREE.MeshStandardMaterial({
              color: i % 3 === 0 ? 0xf1f5f9 : i % 3 === 1 ? 0xcbd5e1 : 0x64748b,
              roughness: 1,
              transparent: true,
              opacity: 0.84,
              depthWrite: false,
            });
            const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75 + (i % 4) * 0.55, 1), smokeMat);
            const ang = (i / 22) * Math.PI * 2 + (i % 2) * 0.2;
            const rad = i < 4 ? 0.35 + i * 0.2 : 1.6 + (i % 4) * 0.72;
            puff.position.set(Math.cos(ang) * rad, 0.9 + (i % 5) * 0.55, Math.sin(ang) * rad);
            puff.userData = { baseScale: 0.85 + (i % 3) * 0.2, phase: i * 0.7 };
            vis.group.add(puff);
            puffs.push(puff);
          }
          vis.smokePuffs = puffs;
        } else if (g.type === 'incendiary') {
          this.spawnBlastLight({ x: g.x, y: g.y, z: g.z }, 0xf97316, 11, 16, 0.85);
          this.spawnCraterDecal({ x: g.x, y: g.y, z: g.z }, GRENADES.incendiary.radius * 0.88, 6.2);

          const fireMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
          });
          const disc = new THREE.Mesh(new THREE.CircleGeometry(GRENADES.incendiary.radius, 30), fireMat);
          disc.rotation.x = -Math.PI / 2;
          disc.position.y = 0.05;
          const innerDisc = new THREE.Mesh(
            new THREE.CircleGeometry(GRENADES.incendiary.radius * 0.55, 24),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
          );
          innerDisc.rotation.x = -Math.PI / 2;
          innerDisc.position.y = 0.07;
          vis.group.add(disc, innerDisc);

          const flames: THREE.Mesh[] = [];
          for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * Math.PI * 2;
            const r = (i % 4) * 0.95 + 0.35;
            const fMat = new THREE.MeshBasicMaterial({
              color: i % 3 === 0 ? 0xfef08a : i % 3 === 1 ? 0xfb923c : 0xef4444,
              transparent: true,
              opacity: 0.86,
            });
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38 + (i % 2) * 0.14, 1.45 + (i % 3) * 0.4, 7), fMat);
            cone.position.set(Math.cos(ang) * r, 0.72, Math.sin(ang) * r);
            vis.group.add(cone);
            flames.push(cone);
          }
          vis.flames = flames;
        } else if (g.type === 'flash') {
          this.spawnBlastLight({ x: g.x, y: g.y, z: g.z }, 0xffffff, 20, 26, 0.38);

          const flashSphere = new THREE.Mesh(
            new THREE.SphereGeometry(2.1, 14, 14),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
          );
          vis.group.add(flashSphere);

          // 6 crisp starburst spikes
          const spikeGeo = new THREE.ConeGeometry(0.28, 3.8, 5);
          const spikeDirs: [number, number, number][] = [
            [Math.PI / 2, 0, 0],
            [-Math.PI / 2, 0, 0],
            [0, 0, Math.PI / 2],
            [0, 0, -Math.PI / 2],
            [0, 0, 0],
            [Math.PI, 0, 0],
          ];
          for (const [rx, ry, rz] of spikeDirs) {
            const sp = new THREE.Mesh(
              spikeGeo,
              new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 })
            );
            sp.rotation.set(rx, ry, rz);
            vis.group.add(sp);
          }

          for (let r = 0; r < 2; r++) {
            const wave = new THREE.Mesh(
              this.ringGeo,
              new THREE.MeshBasicMaterial({
                color: r === 0 ? 0xffffff : 0xbae6fd,
                transparent: true,
                opacity: 0.95,
                side: THREE.DoubleSide,
              })
            );
            wave.position.set(g.x, g.y + 0.14, g.z);
            if (r === 1) wave.rotation.set(0.55, 0.3, 0);
            wave.scale.setScalar(0.5);
            this.scene.add(wave);
            this.shockwaves.push({ mesh: wave, life: 0.44 + r * 0.08, maxLife: 0.44 + r * 0.08, maxScale: 9.0 });
          }

          for (let i = 0; i < 18; i++) {
            const sp = new THREE.Mesh(
              this.sparkGeo,
              new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
            );
            sp.position.set(g.x, g.y + 0.35, g.z);
            this.scene.add(sp);
            const ang = (i / 18) * Math.PI * 2;
            const spd = 8 + Math.random() * 7;
            this.sparks.push({
              mesh: sp,
              vel: new THREE.Vector3(Math.cos(ang) * spd, 2.4 + Math.random() * 5.2, Math.sin(ang) * spd),
              gravity: 10,
              life: 0.4,
              maxLife: 0.4,
            });
          }
        } else if (g.type === 'plasma') {
          this.spawnBlastLight({ x: g.x, y: g.y, z: g.z }, 0x22d3ee, 14, 20, 0.65);

          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(GRENADES.plasma.radius * 0.78, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshBasicMaterial({
              color: 0x06b6d4,
              transparent: true,
              opacity: 0.22,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const floorRing = new THREE.Mesh(
            new THREE.RingGeometry(GRENADES.plasma.radius * 0.72, GRENADES.plasma.radius * 0.84, 34),
            new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
          );
          floorRing.rotation.x = -Math.PI / 2;
          floorRing.position.y = 0.06;

          const empRings: THREE.Mesh[] = [];
          for (let r = 0; r < 3; r++) {
            const torus = new THREE.Mesh(
              new THREE.TorusGeometry(2.1 + r * 0.85, 0.06, 8, 30),
              new THREE.MeshBasicMaterial({ color: r === 1 ? 0xa5f3fc : 0x22d3ee, transparent: true, opacity: 0.88 })
            );
            torus.position.y = 1.05 + r * 0.25;
            torus.rotation.set(r === 0 ? 0.55 : r === 1 ? -0.55 : 0.15, r * 0.9, 0.25);
            vis.group.add(torus);
            empRings.push(torus);
          }

          // Dynamic jittering lightning bolt lines
          const empArcs: THREE.Line[] = [];
          for (let a = 0; a < 4; a++) {
            const pts: THREE.Vector3[] = [];
            for (let s = 0; s <= 6; s++) pts.push(new THREE.Vector3(0, s * 0.4, 0));
            const arcGeo = new THREE.BufferGeometry().setFromPoints(pts);
            const arc = new THREE.Line(
              arcGeo,
              new THREE.LineBasicMaterial({ color: a % 2 === 0 ? 0xe0f2fe : 0x22d3ee, transparent: true, opacity: 0.95 })
            );
            vis.group.add(arc);
            empArcs.push(arc);
          }

          vis.group.add(dome, floorRing);
          vis.empRings = empRings;
          vis.empArcs = empArcs;

          const wave = new THREE.Mesh(
            this.ringGeo,
            new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
          );
          wave.position.set(g.x, g.y + 0.14, g.z);
          wave.scale.setScalar(0.5);
          this.scene.add(wave);
          this.shockwaves.push({ mesh: wave, life: 0.48, maxLife: 0.48, maxScale: 7.8 });
        } else {
          // Frag & Cluster multi-stage explosions: blast light + crater + core + fireball + shockwaves + rising smoke + bouncing shrapnel
          const sc = g.isMini ? 0.65 : 1.0;
          const isCluster = g.type === 'cluster';
          this.spawnBlastLight(
            { x: g.x, y: g.y, z: g.z },
            isCluster ? 0xfacc15 : 0xff7b1c,
            13 * sc,
            18 * sc,
            0.38
          );
          this.spawnCraterDecal({ x: g.x, y: g.y, z: g.z }, 2.6 * sc, 4.5);

          const coreFlash = new THREE.Mesh(
            new THREE.SphereGeometry(1.1 * sc, 12, 12),
            new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.95 })
          );
          coreFlash.position.set(g.x, g.y + 0.55, g.z);
          this.scene.add(coreFlash);
          this.shockwaves.push({ mesh: coreFlash, life: 0.2, maxLife: 0.2, maxScale: 1.9 * sc, startScale: 0.5 });

          const fireball = new THREE.Mesh(
            new THREE.SphereGeometry(1.65 * sc, 14, 14),
            new THREE.MeshBasicMaterial({
              color: isCluster ? 0xfacc15 : 0xf97316,
              transparent: true,
              opacity: 0.88,
            })
          );
          fireball.position.set(g.x, g.y + 0.7, g.z);
          this.scene.add(fireball);
          this.shockwaves.push({
            mesh: fireball,
            life: 0.36,
            maxLife: 0.36,
            maxScale: 2.15 * sc,
            startScale: 0.45,
            riseSpeed: 1.8,
          });

          for (let r = 0; r < 2; r++) {
            const waveMat = new THREE.MeshBasicMaterial({
              color: isCluster ? 0xfacc15 : r === 0 ? 0xf97316 : 0xfef08a,
              transparent: true,
              opacity: 0.92,
              side: THREE.DoubleSide,
            });
            const wave = new THREE.Mesh(this.ringGeo, waveMat);
            wave.position.set(g.x, g.y + 0.14 + r * 0.25, g.z);
            if (r === 1) wave.rotation.set(0.28, 0.4, 0.15);
            wave.scale.setScalar(0.45 * sc);
            this.scene.add(wave);
            this.shockwaves.push({ mesh: wave, life: 0.46 + r * 0.08, maxLife: 0.46 + r * 0.08, maxScale: 6.4 * sc });
          }

          // Rising smoke puffs
          const smokeCnt = g.isMini ? 4 : 7;
          for (let s = 0; s < smokeCnt; s++) {
            const sm = new THREE.Mesh(
              this.smokePuffGeo,
              new THREE.MeshStandardMaterial({
                color: s < 2 ? 0xfb923c : 0x334155,
                roughness: 1,
                transparent: true,
                opacity: 0.8,
                depthWrite: false,
              })
            );
            sm.scale.setScalar(0.55 * sc);
            sm.position.set(g.x + (Math.random() - 0.5) * 1.2 * sc, g.y + 0.55, g.z + (Math.random() - 0.5) * 1.2 * sc);
            this.scene.add(sm);
            this.sparks.push({
              mesh: sm,
              vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 3.0 + Math.random() * 2.5, (Math.random() - 0.5) * 2.2),
              gravity: -1.1,
              life: 1.05 + Math.random() * 0.4,
              maxLife: 1.45,
              growRate: 2.0 * sc,
              startOpacity: 0.8,
            });
          }

          const count = g.isMini ? 12 : 22;
          for (let i = 0; i < count; i++) {
            const isShard = i < 6;
            const emMat = new THREE.MeshBasicMaterial({
              color: isShard ? 0x334155 : i % 2 === 0 ? 0xfef08a : 0xef4444,
              transparent: true,
              opacity: 0.96,
            });
            const em = new THREE.Mesh(isShard ? this.shardGeo : this.sparkGeo, emMat);
            em.position.set(g.x, g.y + 0.35, g.z);
            this.scene.add(em);
            const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
            const spd = (6.5 + Math.random() * 9) * sc;
            this.sparks.push({
              mesh: em,
              vel: new THREE.Vector3(Math.cos(ang) * spd, (4.2 + Math.random() * 6.5) * sc, Math.sin(ang) * spd),
              rotVel: new THREE.Vector3(Math.random() * 16, Math.random() * 16, Math.random() * 16),
              gravity: 19,
              life: 0.65 + Math.random() * 0.35,
              maxLife: 1.0,
              bounce: true,
            });
          }
        }
      } else if (vis.detonated) {
        if (vis.flames) {
          for (let i = 0; i < vis.flames.length; i++) {
            const f = vis.flames[i];
            f.scale.y = 0.72 + Math.sin(now * 0.02 + i * 1.1) * 0.45;
            f.rotation.y += 0.08;
          }
          if (Math.random() < 0.48) {
            const isSmoke = Math.random() < 0.32;
            const em = new THREE.Mesh(
              isSmoke ? this.smokePuffGeo : this.sparkGeo,
              new THREE.MeshBasicMaterial({
                color: isSmoke ? 0x1e293b : 0xfef08a,
                transparent: true,
                opacity: isSmoke ? 0.55 : 0.88,
              })
            );
            if (isSmoke) em.scale.setScalar(0.35);
            em.position.set(
              g.x + (Math.random() - 0.5) * 4.5,
              g.y + 0.45,
              g.z + (Math.random() - 0.5) * 4.5
            );
            this.scene.add(em);
            this.sparks.push({
              mesh: em,
              vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 3.4 + Math.random() * 2.2, (Math.random() - 0.5) * 1.4),
              gravity: -1.6,
              life: isSmoke ? 0.85 : 0.48,
              maxLife: isSmoke ? 0.85 : 0.48,
              growRate: isSmoke ? 1.4 : undefined,
            });
          }
        }
        if (vis.empRings) {
          vis.empRings[0].rotation.y += 0.09;
          vis.empRings[1].rotation.y -= 0.11;
          if (vis.empRings[2]) vis.empRings[2].rotation.z += 0.08;
          if (vis.empArcs) {
            const r = GRENADES.plasma.radius * 0.7;
            for (let a = 0; a < vis.empArcs.length; a++) {
              const arc = vis.empArcs[a];
              const posAttr = arc.geometry.getAttribute('position') as THREE.BufferAttribute;
              const ang = now * 0.004 + (a / vis.empArcs.length) * Math.PI * 2;
              for (let s = 0; s < posAttr.count; s++) {
                const frac = s / (posAttr.count - 1);
                const rad = frac * r;
                const jitter = s === 0 || s === posAttr.count - 1 ? 0 : (Math.random() - 0.5) * 0.75;
                posAttr.setXYZ(
                  s,
                  Math.cos(ang) * rad + jitter,
                  0.3 + Math.sin(frac * Math.PI) * 1.8 + (Math.random() - 0.5) * 0.45,
                  Math.sin(ang) * rad + jitter
                );
              }
              posAttr.needsUpdate = true;
            }
          }
          if (Math.random() < 0.45) {
            const sp = new THREE.Mesh(
              this.sparkGeo,
              new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92 })
            );
            sp.position.set(
              g.x + (Math.random() - 0.5) * 5.2,
              g.y + 0.3 + Math.random() * 1.8,
              g.z + (Math.random() - 0.5) * 5.2
            );
            this.scene.add(sp);
            this.sparks.push({
              mesh: sp,
              vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, 2.4 + Math.random() * 1.8, (Math.random() - 0.5) * 2.0),
              gravity: -0.6,
              life: 0.35,
              maxLife: 0.35,
            });
          }
        }
        if (vis.smokePuffs) {
          vis.group.rotation.y += 0.005;
          for (const puff of vis.smokePuffs) {
            const base = (puff.userData.baseScale as number) || 1;
            const phase = (puff.userData.phase as number) || 0;
            puff.scale.setScalar(base + Math.sin(now * 0.002 + phase) * 0.12);
          }
        }
      }
    }

    for (const [id, vis] of this.grenadeVisuals.entries()) {
      if (!active.has(id)) {
        if (vis.dangerRing) {
          this.scene.remove(vis.dangerRing);
          vis.dangerRing.geometry.dispose();
          (vis.dangerRing.material as THREE.Material).dispose();
        }
        this.scene.remove(vis.group);
        vis.group.traverse((o) => {
          if ((o as THREE.Mesh).isMesh || (o as THREE.Line).isLine) {
            const m = o as THREE.Mesh | THREE.Line;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.grenadeVisuals.delete(id);
      }
    }
  }

  private clearGrenades() {
    this.syncGrenades([]);
  }

  private spawnImpactSparks(point: Vec3, isBlood = false) {
    const color = isBlood ? 0xef4444 : 0xfbbf24;
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(point.x, point.y, point.z);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6.5, 1.5 + Math.random() * 4.2, (Math.random() - 0.5) * 6.5),
        gravity: 14,
        life: 0.28 + Math.random() * 0.14,
        maxLife: 0.42,
      });
    }
  }

  private spawnShellCasing() {
    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_dir);
    const right = _vec3B.set(-_dir.z, 0, _dir.x).normalize();

    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(_vec3A).addScaledVector(_dir, 0.35).addScaledVector(right, 0.22);
    mesh.position.y -= 0.12;
    this.scene.add(mesh);
    this.shells.push({
      mesh,
      vel: right.clone().multiplyScalar(2.4 + Math.random()).add(new THREE.Vector3(0, 2.2 + Math.random(), 0)),
      rotVel: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
      life: 0.75,
    });
  }

  public spawnShotFx(shooterId: string, weaponId: WeaponId, origin: Vec3, endPoint: Vec3, hitPlayerId?: string) {
    if (shooterId !== this.localPlayerId) {
      const dist = Math.hypot(origin.x - this.pos.x, origin.z - this.pos.z);
      const vol = Math.max(0.08, 1 - dist / 65);
      AudioEngine.playShoot(weaponId, vol * 0.65);
      const shooterRig = this.remoteRigs.get(shooterId);
      if (shooterRig) {
        shooterRig.shootAnimTimer = weaponId === 'knife' ? 0.28 : 0.14;
      }
    }

    if (hitPlayerId) {
      const rig = this.remoteRigs.get(hitPlayerId);
      if (rig) rig.hitFlashTimer = 0.15;
    }

    if (weaponId === 'knife') {
      if (hitPlayerId) {
        this.spawnImpactSparks(endPoint, true);
      }
      return;
    }

    this.spawnImpactSparks(endPoint, Boolean(hitPlayerId));

    _vec3A.set(origin.x, origin.y, origin.z);
    _vec3B.set(endPoint.x, endPoint.y, endPoint.z);
    const len = _vec3A.distanceTo(_vec3B);
    if (len < 0.1) return;

    const weapon = WEAPONS[weaponId];
    const mat = new THREE.MeshBasicMaterial({
      color: weapon.tracerColor,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.scale.set(1, 1, len);
    mesh.position.copy(_vec3A).lerp(_vec3B, 0.5);
    mesh.lookAt(_vec3B);
    this.scene.add(mesh);
    this.tracers.push({ line: mesh, life: 0.085, maxLife: 0.085 });
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    const h = this.slideTimer > 0 ? 0.95 : this.keys.has('ControlLeft') || this.keys.has('KeyC') ? 1.15 : 1.72;
    return collidesWithBlocks(x, y, z, 0.42, h, this.currentMapId, this.intactBarrelIds);
  }

  private evaluateFramePerformance(frameTime: number) {
    if (this.lowPerformanceMode) return;
    if (this.performanceCheckStartedAt === 0) {
      this.performanceCheckStartedAt = frameTime;
      this.previousPerformanceFrameAt = frameTime;
      return;
    }

    const frameDuration = frameTime - this.previousPerformanceFrameAt;
    this.previousPerformanceFrameAt = frameTime;
    if (frameTime - this.performanceCheckStartedAt < 3000) return;

    this.slowFrameStreak =
      frameDuration > 40 ? this.slowFrameStreak + 1 : Math.max(0, this.slowFrameStreak - 2);
    if (this.slowFrameStreak >= 20) {
      this.enableLowPerformanceMode();
    }
  }

  private enableLowPerformanceMode() {
    if (this.lowPerformanceMode) return;
    this.lowPerformanceMode = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 0.9));
    this.renderer.shadowMap.enabled = false;
    this.sunLight.castShadow = false;
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.composer?.dispose();
    this.composer = null;
    this.ambientParticles?.geometry.setDrawRange(0, 90);
    this.handleResize();
  }

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    }
  }

  private handlePointerLockChange() {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    }
  }

  private handleWindowBlur() {
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.callbacks.onPttChange?.(false);
    this.callbacks.onToggleScoreboard?.(false);
  }

  private handleWheel(e: WheelEvent) {
    if (this.mode !== 'playing' || this.uiModalOpen) return;
    const curSlot = WEAPONS[this.currentWeapon].slot;
    const dir = e.deltaY > 0 ? 1 : -1;
    const nextSlot = ((curSlot - 1 + dir + 3) % 3) + 1;
    this.callbacks.onSlotSwitch?.(nextSlot as LoadoutSlot);
  }

  private triggerSlide() {
    if (!this.localAlive || this.uiModalOpen || !this.grounded) return;
    if (this.slideTimer > 0 || this.slideCooldown > 0) return;

    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW')) moveFwd += 1;
    if (this.keys.has('KeyS')) moveFwd -= 1;
    if (this.keys.has('KeyD')) moveRight += 1;
    if (this.keys.has('KeyA')) moveRight -= 1;

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (moveFwd === 0 && moveRight === 0 && horizSpeed < 2.2) return;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let dx = fwdX * moveFwd + rightX * moveRight;
    let dz = fwdZ * moveFwd + rightZ * moveRight;
    const len = Math.hypot(dx, dz);
    if (len > 0.001) {
      dx /= len;
      dz /= len;
    } else {
      dx = fwdX;
      dz = fwdZ;
    }

    this.slideDir.set(dx, dz);
    this.slideTimer = 0.62;
    this.slideCooldown = 1.05;
    this.slideDustTimer = 0;
    this.vel.x = dx * 14.5;
    this.vel.z = dz * 14.5;
    AudioEngine.playSlide();
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.mode !== 'playing') return;

    if (e.code === 'Enter' || e.code === 'KeyT') {
      if (!this.uiModalOpen) {
        e.preventDefault();
        this.callbacks.onToggleChat?.();
      }
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!this.uiModalOpen) this.callbacks.onToggleScoreboard?.(true);
      return;
    }

    if (e.code === 'KeyB') {
      e.preventDefault();
      this.callbacks.onToggleLoadout?.();
      return;
    }

    if (this.uiModalOpen) return;

    const firstPress = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (e.code === 'Space') {
      this.jumpBufferTimer = 0.14;
    } else if (e.code === 'KeyC' && firstPress) {
      this.triggerSlide();
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'KeyE' && firstPress) {
      if (
        this.lootChestState &&
        !this.lootChestState.opened &&
        Math.hypot(this.pos.x - this.lootChestState.x, this.pos.z - this.lootChestState.z) <= 3.2
      ) {
        this.callbacks.onLootChestOpen?.();
      }
    } else if (e.code === 'KeyF') {
      this.inspectTimer = 0.85;
    } else if (e.code === 'KeyG' || e.code === 'Digit4') {
      this.throwGrenade();
    } else if (e.code === 'KeyV') {
      this.callbacks.onPttChange?.(true);
    } else if (e.code === 'Digit1') {
      this.callbacks.onSlotSwitch?.(1);
    } else if (e.code === 'Digit2') {
      this.callbacks.onSlotSwitch?.(2);
    } else if (e.code === 'Digit3') {
      this.callbacks.onSlotSwitch?.(3);
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.code);
    if (e.code === 'Tab') {
      this.callbacks.onToggleScoreboard?.(false);
    } else if (e.code === 'KeyV') {
      this.callbacks.onPttChange?.(false);
    }
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.mode !== 'playing' || !this.pointerLocked || this.uiModalOpen || !this.localAlive) return;
    const adsScale = this.adsBlend > 0.5 ? 0.55 : 1.0;
    const mult = 0.0021 * this.sensitivity * adsScale;
    this.yaw -= e.movementX * mult;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * mult, -1.48, 1.48);

    const swayMult = this.adsBlend > 0.5 ? 0.00028 : 0.00075;
    this.swayX = THREE.MathUtils.clamp(this.swayX - e.movementX * swayMult, -0.028, 0.028);
    this.swayY = THREE.MathUtils.clamp(this.swayY + e.movementY * swayMult, -0.022, 0.022);
  }

  private handleTouchStart(e: TouchEvent) {
    if (this.mode !== 'playing' || this.uiModalOpen) return;
    const touch = Array.from(e.touches).find((item) => item.target === this.renderer.domElement);
    if (!touch) return;
    e.preventDefault();
    this.touchAimPointerId = touch.identifier;
    this.touchAimLastX = touch.clientX;
    this.touchAimLastY = touch.clientY;
  }

  private handleTouchMove(e: TouchEvent) {
    if (this.touchAimPointerId === null || !this.localAlive) return;
    const touch = Array.from(e.touches).find((item) => item.identifier === this.touchAimPointerId);
    if (!touch) return;
    e.preventDefault();
    const dx = touch.clientX - this.touchAimLastX;
    const dy = touch.clientY - this.touchAimLastY;
    this.touchAimLastX = touch.clientX;
    this.touchAimLastY = touch.clientY;
    this.yaw -= dx * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.48, 1.48);
  }

  private handleTouchEnd(e: TouchEvent) {
    if (this.touchAimPointerId === null) return;
    if (!Array.from(e.touches).some((item) => item.identifier === this.touchAimPointerId)) {
      this.touchAimPointerId = null;
    }
  }

  private handleMouseDown(e: MouseEvent) {
    if (this.mode !== 'playing' || this.uiModalOpen) return;
    if (!this.pointerLocked) {
      this.requestPointerLock();
      return;
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      if (WEAPONS[this.currentWeapon].isMelee) {
        this.meleeHoldStartedAt = performance.now();
      } else {
        this.tryShoot(false);
      }
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      if (WEAPONS[this.currentWeapon].isMelee) {
        this.tryShoot(true);
      }
    }
  }

  private handleMouseUp(e: MouseEvent) {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      if (WEAPONS[this.currentWeapon].isMelee && this.meleeHoldStartedAt > 0) {
        const heldFor = performance.now() - this.meleeHoldStartedAt;
        this.meleeHoldStartedAt = 0;
        if (heldFor >= 180) {
          this.throwMelee();
        } else {
          this.tryShoot(false);
        }
      }
    }
    if (e.button === 2) this.mouseDownRight = false;
  }

  private startReload() {
    const weapon = WEAPONS[this.currentWeapon];
    if (weapon.isMelee || this.reloading || this.ammoMap[this.currentWeapon] >= weapon.magSize) return;
    this.reloading = true;
    this.reloadTimer = weapon.reloadMs / 1000;
    AudioEngine.playReload();
  }

  private throwGrenade() {
    if (!this.localAlive) return;
    const nowSec = performance.now() / 1000;
    if (nowSec - this.lastGrenadeAt < 4.5) return;
    this.lastGrenadeAt = nowSec;
    this.throwAnimTimer = 0.36;
    AudioEngine.playGrenadeThrow();

    this.camera.getWorldDirection(_dir);
    const origin = {
      x: this.pos.x + _dir.x * 0.75,
      y: this.pos.y + this.eyeHeight - 0.1,
      z: this.pos.z + _dir.z * 0.75,
    };
    const velocity = {
      x: _dir.x * 18.0,
      y: _dir.y * 18.0 + 5.0,
      z: _dir.z * 18.0,
    };
    this.callbacks.onGrenadeSend({
      grenadeId: this.currentGrenade,
      origin,
      velocity,
    });
  }

  private tryShoot(heavyMelee = false) {
    if (!this.localAlive || this.reloading || this.fireCooldown > 0) return;
    const weapon = WEAPONS[this.currentWeapon];

    const intactBarrelProxies: THREE.Object3D[] = [];
    for (const [bId, ref] of this.barrelRefs.entries()) {
      if (this.intactBarrelIds.has(bId)) {
        intactBarrelProxies.push(ref.proxy);
      }
    }

    if (weapon.isMelee) {
      this.fireCooldown = (heavyMelee ? 560 : weapon.fireRateMs) / 1000;
      this.meleeSwingTimer = heavyMelee ? 0.34 : 0.24;
      this.meleeHeavySwing = heavyMelee;
      this.inspectTimer = 0;
      AudioEngine.playKnifeSlash(heavyMelee, 1.0);

      const enemyTargets: THREE.Object3D[] = [];
      for (const rig of this.remoteRigs.values()) {
        if (rig.alive && rig.team !== this.localTeam) {
          enemyTargets.push(...rig.hitMeshes);
        }
      }
      this.camera.getWorldPosition(_vec3A);
      this.camera.getWorldDirection(_dir);
      this.raycaster.set(_vec3A, _dir);
      this.raycaster.far = 3.5;

      const playerHits = enemyTargets.length > 0 ? this.raycaster.intersectObjects(enemyTargets, false) : [];
      const barrelHits =
        intactBarrelProxies.length > 0 ? this.raycaster.intersectObjects(intactBarrelProxies, false) : [];

      if (playerHits.length > 0) {
        const hit = playerHits[0];
        AudioEngine.playKnifeHit();
        this.cameraShake = Math.min(0.12, this.cameraShake + 0.05);
        this.spawnImpactSparks(hit.point, true);
        this.callbacks.onShootSend({
          origin: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
          dir: { x: _dir.x, y: _dir.y, z: _dir.z },
          weaponId: 'knife',
          hitTargetId: hit.object.userData.playerId,
          headshot: Boolean(hit.object.userData.isHead),
          hitPoint: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
          heavyMelee,
        });
      } else if (barrelHits.length > 0) {
        const bHit = barrelHits[0];
        const bId = bHit.object.userData.barrelId as string;
        AudioEngine.playKnifeHit();
        this.triggerBarrelHit(bId, 0.65, { x: bHit.point.x, y: bHit.point.y, z: bHit.point.z });
        this.callbacks.onShootSend({
          origin: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
          dir: { x: _dir.x, y: _dir.y, z: _dir.z },
          weaponId: 'knife',
          hitBarrelId: bId,
          hitPoint: { x: bHit.point.x, y: bHit.point.y, z: bHit.point.z },
          heavyMelee,
        });
      }
      return;
    }

    if (this.ammoMap[this.currentWeapon] <= 0) {
      this.startReload();
      return;
    }

    this.ammoMap[this.currentWeapon] -= 1;
    this.fireCooldown = weapon.fireRateMs / 1000;
    this.inspectTimer = 0;
    this.slideRecipTimer = 0.09;
    if (this.currentWeapon === 'shotgun') {
      this.pumpAnimTimer = 0.28;
    } else if (this.currentWeapon === 'revolver') {
      this.revolverCylinderTarget += Math.PI / 3;
    } else if (this.currentWeapon === 'lmg') {
      this.beltAnimTimer = 0.14;
    }

    AudioEngine.playShoot(this.currentWeapon, 1.0);
    this.muzzleLight.intensity = 4.2;
    this.muzzleLightTimer = 0.05;
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
    this.muzzleFlashMesh.scale.setScalar(0.85 + Math.random() * 0.45);
    this.muzzleFlashTimer = 0.04;

    // Subtle rising muzzle smoke puff in world space
    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_dir);
    const muzzleSmoke = new THREE.Mesh(
      this.smokePuffGeo,
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.28, depthWrite: false })
    );
    muzzleSmoke.scale.setScalar(0.08);
    muzzleSmoke.position.copy(_vec3A).addScaledVector(_dir, 0.85);
    muzzleSmoke.position.y -= 0.08;
    this.scene.add(muzzleSmoke);
    this.sparks.push({
      mesh: muzzleSmoke,
      vel: new THREE.Vector3(_dir.x * 0.9, 0.65, _dir.z * 0.9),
      gravity: -0.6,
      life: 0.26,
      maxLife: 0.26,
      growRate: 0.75,
      startOpacity: 0.28,
    });

    if (this.currentWeapon !== 'revolver') {
      this.spawnShellCasing();
    }

    this.recoilOffset = Math.min(0.16, this.recoilOffset + 0.06);
    this.recoilRot = Math.min(0.18, this.recoilRot + 0.075);
    this.cameraShake = Math.min(0.11, this.cameraShake + weapon.recoilPitch * 0.85);

    this.pitch = THREE.MathUtils.clamp(
      this.pitch + weapon.recoilPitch * (this.adsBlend > 0.5 ? 0.65 : 1),
      -1.48,
      1.48
    );
    this.yaw += (Math.random() - 0.5) * weapon.recoilYaw;

    const moving = Math.hypot(this.vel.x, this.vel.z) > 1.2;
    const spread =
      THREE.MathUtils.lerp(weapon.hipSpread, weapon.adsSpread, this.adsBlend) * (moving ? 1.35 : 1.0);

    const enemyTargets: THREE.Object3D[] = [];
    for (const rig of this.remoteRigs.values()) {
      if (rig.alive && rig.team !== this.localTeam) {
        enemyTargets.push(...rig.hitMeshes);
      }
    }
    const worldRaycastTargets = [...this.mapRaycastTargets, ...intactBarrelProxies];

    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_dir);

    let bestHitTargetId: string | undefined;
    let bestHitBarrelId: string | undefined;
    let bestHitBarrelPoint: Vec3 | undefined;
    let bestHeadshot = false;
    let bestHitPoint: Vec3 | undefined;

    for (let p = 0; p < weapon.pellets; p++) {
      _vec3B.copy(_dir);
      _vec3B.x += (Math.random() - 0.5) * spread * 2;
      _vec3B.y += (Math.random() - 0.5) * spread * 2;
      _vec3B.z += (Math.random() - 0.5) * spread * 2;
      _vec3B.normalize();

      this.raycaster.set(_vec3A, _vec3B);
      this.raycaster.far = weapon.range;

      const mapHits = this.raycaster.intersectObjects(worldRaycastTargets, false);
      const wallDist = mapHits.length > 0 ? mapHits[0].distance : weapon.range;

      const playerHits = enemyTargets.length > 0 ? this.raycaster.intersectObjects(enemyTargets, false) : [];
      if (playerHits.length > 0 && playerHits[0].distance < wallDist) {
        const hit = playerHits[0];
        bestHitTargetId = hit.object.userData.playerId;
        bestHeadshot = bestHeadshot || Boolean(hit.object.userData.isHead);
        bestHitPoint = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
        this.spawnShotFx(this.localPlayerId, this.currentWeapon, _vec3A, hit.point, bestHitTargetId);
      } else {
        if (mapHits.length > 0 && mapHits[0].object.userData.barrelId && !bestHitBarrelId) {
          bestHitBarrelId = mapHits[0].object.userData.barrelId;
          bestHitBarrelPoint = { x: mapHits[0].point.x, y: mapHits[0].point.y, z: mapHits[0].point.z };
        }
        const end = mapHits.length > 0 ? mapHits[0].point : _vec3C.copy(_vec3A).addScaledVector(_vec3B, weapon.range);
        if (!bestHitPoint) bestHitPoint = { x: end.x, y: end.y, z: end.z };
        this.spawnShotFx(this.localPlayerId, this.currentWeapon, _vec3A, end);
      }
    }

    if (!bestHitTargetId && bestHitBarrelId) {
      this.triggerBarrelHit(bestHitBarrelId, 0.65, bestHitBarrelPoint);
    }

    this.callbacks.onShootSend({
      origin: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
      dir: { x: _dir.x, y: _dir.y, z: _dir.z },
      weaponId: this.currentWeapon,
      hitTargetId: bestHitTargetId,
      hitBarrelId: bestHitTargetId ? undefined : bestHitBarrelId,
      headshot: bestHeadshot,
      hitPoint: bestHitPoint,
    });

    if (this.ammoMap[this.currentWeapon] === 0) {
      this.startReload();
    }
  }

  private throwMelee() {
    if (!this.localAlive || this.fireCooldown > 0) return;
    this.fireCooldown = 0.72;
    this.throwAnimTimer = 0.36;
    this.meleeHeavySwing = true;
    AudioEngine.playKnifeSlash(true, 1.15);
    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_dir);
    this.raycaster.set(_vec3A, _dir);
    this.raycaster.far = 18;
    const enemies = Array.from(this.remoteRigs.values())
      .filter((rig) => rig.alive && rig.team !== this.localTeam)
      .flatMap((rig) => rig.hitMeshes);
    const hit = enemies.length > 0 ? this.raycaster.intersectObjects(enemies, false)[0] : undefined;
    if (hit) {
      AudioEngine.playKnifeHit();
      this.spawnImpactSparks(hit.point, true);
    }
    this.callbacks.onShootSend({
      origin: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
      dir: { x: _dir.x, y: _dir.y, z: _dir.z },
      weaponId: 'knife',
      hitTargetId: hit?.object.userData.playerId,
      headshot: Boolean(hit?.object.userData.isHead),
      hitPoint: hit ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : undefined,
      heavyMelee: true,
      thrownMelee: true,
    });
  }

  private tick = (frameTime?: number) => {
    if (this.disposed) return;
    if (document.hidden) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    if (frameTime !== undefined) {
      this.evaluateFramePerformance(frameTime);
    }
    if (this.lowPerformanceMode && frameTime !== undefined) {
      if (frameTime - this.lastLowPerformanceFrameAt < 1000 / 30) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
      this.lastLowPerformanceFrameAt = frameTime;
    }

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const now = performance.now();

    for (const prop of this.animatedProps) {
      prop.rotation.z += dt * 0.9;
    }

    // Animate explosive barrels (hit wobble, pulsing warning beacon, respawn drop-in)
    for (const ref of this.barrelRefs.values()) {
      if (!ref.group.visible) continue;
      if (ref.hitShakeTimer > 0) {
        ref.hitShakeTimer = Math.max(0, ref.hitShakeTimer - dt);
        const w = (ref.hitShakeTimer / 0.24) * 0.14;
        ref.bodyGroup.rotation.z = Math.sin(now * 0.08) * w;
        ref.bodyGroup.rotation.x = Math.cos(now * 0.065) * w * 0.8;
      } else {
        ref.bodyGroup.rotation.z = THREE.MathUtils.damp(ref.bodyGroup.rotation.z, 0, 14, dt);
        ref.bodyGroup.rotation.x = THREE.MathUtils.damp(ref.bodyGroup.rotation.x, 0, 14, dt);
      }
      if (ref.respawnAnim > 0 && ref.respawnAnim < 1) {
        ref.respawnAnim = Math.min(1, ref.respawnAnim + dt * 3.5);
        const ease = 1 - Math.pow(1 - ref.respawnAnim, 3);
        ref.bodyGroup.scale.setScalar(0.2 + ease * 0.8);
        ref.bodyGroup.position.y = (1 - ease) * 0.9;
      } else {
        ref.bodyGroup.scale.setScalar(1);
        ref.bodyGroup.position.y = 0;
      }
      const pulseSpeed = 0.005 + ref.heatLevel * 0.025;
      ref.beaconMat.emissiveIntensity = 1.1 + ref.heatLevel * 1.4 + Math.sin(now * pulseSpeed) * 0.65;
    }

    // Animate atmospheric map particles
    if (this.ambientParticles && now - this.lastAmbientUpdateAt >= (this.lowPerformanceMode ? 50 : 33)) {
      this.lastAmbientUpdateAt = now;
      const posAttr = this.ambientParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const { speeds, halfX, halfZ, isRising } = this.ambientParticles.userData as {
        speeds: Float32Array;
        halfX: number;
        halfZ: number;
        isRising: boolean;
      };
      for (let i = 0; i < posAttr.count; i++) {
        let px = posAttr.getX(i) + speeds[i * 3] * dt;
        let py = posAttr.getY(i) + speeds[i * 3 + 1] * dt;
        let pz = posAttr.getZ(i) + speeds[i * 3 + 2] * dt;
        if (px > halfX) px = -halfX;
        else if (px < -halfX) px = halfX;
        if (pz > halfZ) pz = -halfZ;
        else if (pz < -halfZ) pz = halfZ;
        if (isRising && py > 18) py = 0.4;
        else if (!isRising && py < 0.3) py = 17.5;
        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;
    }

    if (this.mode === 'title') {
      this.titleOrbitAngle += dt * (this.showcaseFocus === 'customizer' ? 0.14 : 0.22);
      const r = this.showcaseFocus === 'customizer' ? 3.55 : 6.2;
      const hx = this.showcasePos.x;
      const hy = this.showcasePos.y;
      const hz = this.showcasePos.z;
      this.camera.position.set(
        hx + Math.cos(this.titleOrbitAngle) * r,
        hy + (this.showcaseFocus === 'customizer' ? 1.65 : 2.35),
        hz + Math.sin(this.titleOrbitAngle) * r
      );
      this.camera.lookAt(hx, hy + (this.showcaseFocus === 'customizer' ? 1.25 : 1.35), hz);
      if (this.showcaseRig) {
        this.showcaseRig.group.rotation.y = Math.sin(now * 0.0008) * 0.35 + 0.35;
        this.showcaseRig.upperBody.position.y = 0.86 + Math.sin(now * 0.0025) * 0.018;
      }
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.showcaseFocus === 'customizer' ? 46 : 54, 6, dt);
      this.camera.updateProjectionMatrix();
    } else {
      this.stepPlaying(dt, now);
    }

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.line.material as THREE.MeshBasicMaterial).opacity = (tr.life / tr.maxLife) * 0.85;
      }
    }

    // Update impact sparks, smoke clouds, bouncing shards, and embers
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        sp.vel.y -= sp.gravity * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        if (sp.bounce && sp.mesh.position.y <= 0.08 && sp.vel.y < 0) {
          sp.mesh.position.y = 0.08;
          sp.vel.y = Math.abs(sp.vel.y) * 0.42;
          sp.vel.x *= 0.72;
          sp.vel.z *= 0.72;
        }
        if (sp.growRate) {
          sp.mesh.scale.addScalar(sp.growRate * dt);
        }
        if (sp.rotVel) {
          sp.mesh.rotation.x += sp.rotVel.x * dt;
          sp.mesh.rotation.y += sp.rotVel.y * dt;
          sp.mesh.rotation.z += sp.rotVel.z * dt;
        }
        const mat = sp.mesh.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
        const baseOp = sp.startOpacity ?? 1;
        mat.opacity = Math.min(baseOp, (sp.life / sp.maxLife) * baseOp * 1.4);
      }
    }

    // Update expanding death & explosion shockwave rings / fireballs
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        if (sw.mesh.geometry !== this.ringGeo) {
          sw.mesh.geometry.dispose();
        }
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const p = 1 - sw.life / sw.maxLife;
        const startSc = sw.startScale ?? 0.3;
        sw.mesh.scale.setScalar(startSc + p * sw.maxScale);
        if (sw.riseSpeed) sw.mesh.position.y += sw.riseSpeed * dt;
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.92;
      }
    }

    // Update transient blast point lights
    for (let i = this.blastLights.length - 1; i >= 0; i--) {
      const bl = this.blastLights[i];
      bl.life -= dt;
      if (bl.life <= 0) {
        this.scene.remove(bl.light);
        this.blastLights.splice(i, 1);
      } else {
        bl.light.intensity = bl.startIntensity * (bl.life / bl.maxLife);
      }
    }

    // Update floor blast craters
    for (let i = this.fadeDecals.length - 1; i >= 0; i--) {
      const fd = this.fadeDecals[i];
      fd.life -= dt;
      if (fd.life <= 0) {
        this.scene.remove(fd.mesh);
        (fd.mesh.material as THREE.Material).dispose();
        this.fadeDecals.splice(i, 1);
      } else {
        const fade = Math.min(1, (fd.life / fd.maxLife) * 2.2);
        (fd.mesh.material as THREE.MeshBasicMaterial).opacity = fd.startOpacity * fade;
      }
    }

    // Update ejected brass shells
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shells.splice(i, 1);
      } else {
        sh.vel.y -= 14 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
      }
    }

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) this.muzzleLight.intensity = 0;
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlashMesh.visible = false;
    }

    if (this.composer && !this.lowPerformanceMode) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.frameId = requestAnimationFrame(this.tick);
  };

  private stepPlaying(dt: number, now: number) {
    const weapon = WEAPONS[this.currentWeapon];
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.drawTimer = Math.max(0, this.drawTimer - dt);
    this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
    this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    this.slideRecipTimer = Math.max(0, this.slideRecipTimer - dt);
    this.pumpAnimTimer = Math.max(0, this.pumpAnimTimer - dt);
    this.beltAnimTimer = Math.max(0, this.beltAnimTimer - dt);
    this.revolverCylinderAngle = THREE.MathUtils.damp(
      this.revolverCylinderAngle,
      this.revolverCylinderTarget,
      18,
      dt
    );

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.ammoMap[this.currentWeapon] = weapon.magSize;
      }
    }

    const sliding = this.slideTimer > 0 && this.localAlive;
    const crouching = !sliding && (this.keys.has('ControlLeft') || this.keys.has('KeyC'));
    const wantAds =
      !weapon.isMelee && (this.mouseDownRight || this.touchAds) && !this.reloading && this.localAlive;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, wantAds ? 1 : 0, 14, dt);

    if ((this.mouseDownLeft || this.touchFire) && weapon.auto && (this.pointerLocked || this.touchFire) && !this.uiModalOpen) {
      this.tryShoot(false);
    }

    let moveFwd = 0;
    let moveRight = 0;
    if (this.localAlive && !this.uiModalOpen) {
      if (this.keys.has('KeyW')) moveFwd += 1;
      if (this.keys.has('KeyS')) moveFwd -= 1;
      if (this.keys.has('KeyD')) moveRight += 1;
      if (this.keys.has('KeyA')) moveRight -= 1;
      moveFwd += this.touchMoveZ;
      moveRight += this.touchMoveX;
    }

    const sprinting =
      moveFwd > 0 &&
      !crouching &&
      !sliding &&
      !wantAds &&
      this.localAlive;

    // Smooth Rivals FOV boost on slide / sprint + zoom on ADS
    const baseFov = sliding ? 88 : sprinting ? 83 : 76;
    const targetFov = THREE.MathUtils.lerp(baseFov, weapon.adsFov, this.adsBlend);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
      this.camera.updateProjectionMatrix();
    }

    const empSlowMult = now < this.slowUntil ? 0.58 : 1.0;

    if (sliding) {
      const slideFrac = this.slideTimer / 0.62;
      const slideSpeed = (6.2 + slideFrac * 8.6) * empSlowMult;
      this.vel.x = this.slideDir.x * slideSpeed;
      this.vel.z = this.slideDir.y * slideSpeed;

      // Spawn floor slide friction sparks/dust
      this.slideDustTimer -= dt;
      if (this.slideDustTimer <= 0 && this.grounded) {
        this.slideDustTimer = 0.06;
        const p = new THREE.Mesh(
          this.sparkGeo,
          new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.7 })
        );
        p.position.set(this.pos.x, this.pos.y + 0.14, this.pos.z);
        this.scene.add(p);
        this.sparks.push({
          mesh: p,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.2 + Math.random(), (Math.random() - 0.5) * 2.5),
          gravity: 8,
          life: 0.22,
          maxLife: 0.22,
        });
      }
    } else {
      const baseSpeed = crouching ? 3.8 : sprinting ? 9.6 : 6.8;
      const speed = baseSpeed * weapon.moveSpeedMult * (wantAds ? 0.72 : 1.0) * empSlowMult;

      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      let wishX = fwdX * moveFwd + rightX * moveRight;
      let wishZ = fwdZ * moveFwd + rightZ * moveRight;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 0.001) {
        wishX /= wishLen;
        wishZ /= wishLen;
      }

      this.vel.x = THREE.MathUtils.damp(this.vel.x, wishX * speed, 15, dt);
      this.vel.z = THREE.MathUtils.damp(this.vel.z, wishZ * speed, 15, dt);
    }

    if (this.grounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.localAlive && !this.uiModalOpen) {
      // Slide-jump momentum bonus!
      this.vel.y = sliding ? 8.5 : 7.8;
      if (sliding) {
        this.slideTimer = 0;
      }
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    this.vel.y -= 20 * dt;

    const nextX = this.pos.x + this.vel.x * dt;
    if (!this.collidesAt(nextX, this.pos.y, this.pos.z)) {
      this.pos.x = nextX;
    } else {
      this.vel.x = 0;
    }

    const nextZ = this.pos.z + this.vel.z * dt;
    if (!this.collidesAt(this.pos.x, this.pos.y, nextZ)) {
      this.pos.z = nextZ;
    } else {
      this.vel.z = 0;
    }

    // Walkable ramps + elevated platforms + crates support height
    const supportY = getSupportHeightAt(this.pos.x, this.pos.z, this.pos.y, this.currentMapId);
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= supportY) {
      if (!this.wasGrounded && this.vel.y < -3.5) {
        AudioEngine.playJumpLand();
        this.cameraDip = Math.min(0.14, Math.abs(this.vel.y) * 0.012);
      }
      this.pos.y = supportY;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    this.wasGrounded = this.grounded;

    this.cameraDip = THREE.MathUtils.damp(this.cameraDip, 0, 14, dt);
    const targetEye = sliding ? 0.85 : crouching ? 1.1 : 1.64;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 16, dt);

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && !sliding && horizSpeed > 1.5) {
      this.walkBobTime += dt * (sprinting ? 13.5 : 9.5);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = sprinting ? 0.27 : 0.41;
        AudioEngine.playFootstep(sprinting);
      }
    }

    // Responsive strafe + dramatic slide camera roll
    const targetRoll = sliding
      ? -0.11
      : -moveRight * 0.022 * (1 - this.adsBlend * 0.7);
    this.strafeRoll = THREE.MathUtils.damp(this.strafeRoll, targetRoll, 12, dt);

    this.cameraShake = Math.max(0, this.cameraShake - dt * 0.38);
    const shakeX = (Math.random() - 0.5) * this.cameraShake;
    const shakeY = (Math.random() - 0.5) * this.cameraShake;

    this.camera.position.set(
      this.pos.x + shakeX,
      this.pos.y +
        this.eyeHeight -
        this.cameraDip +
        (sliding ? 0 : Math.sin(this.walkBobTime * 2) * 0.024 * (1 - this.adsBlend * 0.75)) +
        shakeY,
      this.pos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = this.strafeRoll;

    // Viewmodel recoil, mouse inertia sway, draw raise/twirl, melee slash, F-inspect & mechanical firearm parts
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 16, dt);
    this.recoilRot = THREE.MathUtils.damp(this.recoilRot, 0, 16, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 11, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 11, dt);

    const drawFrac = this.drawTimer / 0.24;
    const drawY = -drawFrac * 0.24;
    const meleePct =
      this.meleeSwingTimer > 0
        ? Math.sin((this.meleeSwingTimer / (this.meleeHeavySwing ? 0.34 : 0.24)) * Math.PI)
        : 0;
    const inspectRaw = this.inspectTimer > 0 ? 1 - this.inspectTimer / 0.85 : 0;
    const inspectPct = this.inspectTimer > 0 ? Math.sin(inspectRaw * Math.PI) : 0;
    const inspectTwist = this.inspectTimer > 0 ? inspectRaw * Math.PI * 2 : 0;
    const throwDip = this.throwAnimTimer > 0 ? Math.sin((this.throwAnimTimer / 0.36) * Math.PI) * 0.14 : 0;

    const reloadProg = this.reloading && weapon.reloadMs > 0
      ? 1 - Math.max(0, this.reloadTimer) / (weapon.reloadMs / 1000)
      : 0;
    const reloadDip = this.reloading ? Math.sin(reloadProg * Math.PI) * 0.16 : 0;

    const activeWeaponGroup = this.weaponModels.get(this.currentWeapon);
    if (activeWeaponGroup) {
      const slideZ = (this.slideRecipTimer / 0.09) * 0.045;
      const pumpZ = Math.sin((this.pumpAnimTimer / 0.28) * Math.PI) * 0.075;
      const beltY = Math.sin((this.beltAnimTimer / 0.14) * Math.PI) * 0.016;
      const magDropY = this.reloading ? -Math.sin(reloadProg * Math.PI) * 0.18 : 0;

      activeWeaponGroup.traverse((part) => {
        if (part.userData.animSlide) {
          if (part.userData.baseZ === undefined) part.userData.baseZ = part.position.z;
          part.position.z = part.userData.baseZ + slideZ;
        }
        if (part.userData.animPump) {
          if (part.userData.baseZ === undefined) part.userData.baseZ = part.position.z;
          part.position.z = part.userData.baseZ + pumpZ;
        }
        if (part.userData.animBelt) {
          if (part.userData.baseY === undefined) part.userData.baseY = part.position.y;
          part.position.y = part.userData.baseY + beltY;
        }
        if (part.userData.animCylinder) {
          part.rotation.z = this.revolverCylinderAngle;
        }
        if (part.userData.animMag) {
          if (part.userData.baseY === undefined) part.userData.baseY = part.position.y;
          part.position.y = part.userData.baseY + magDropY;
        }
      });
    }

    const idleBreath = Math.sin(now * 0.0024) * 0.003 * (1 - this.adsBlend * 0.75);
    const vmX =
      THREE.MathUtils.lerp(0.24, 0.0, this.adsBlend) +
      this.swayX +
      Math.cos(this.walkBobTime) * 0.011 * (1 - this.adsBlend * 0.8) -
      meleePct * (this.meleeHeavySwing ? 0.3 : 0.22);
    const vmY =
      THREE.MathUtils.lerp(-0.22, -0.145, this.adsBlend) +
      this.swayY +
      idleBreath +
      Math.abs(Math.sin(this.walkBobTime)) * 0.013 * (1 - this.adsBlend * 0.8) -
      reloadDip -
      throwDip +
      drawY -
      meleePct * 0.08 +
      inspectPct * 0.05;
    const vmZ = THREE.MathUtils.lerp(-0.45, -0.34, this.adsBlend) + this.recoilOffset - meleePct * 0.25;

    this.viewModelRoot.position.set(vmX, vmY, vmZ);
    this.viewModelRoot.rotation.x =
      this.recoilRot +
      this.swayY * 1.3 -
      reloadDip * 2.5 -
      throwDip * 2.0 -
      meleePct * (this.meleeHeavySwing ? 1.15 : 0.85) +
      inspectPct * 0.35;
    this.viewModelRoot.rotation.y =
      (sprinting ? 0.32 : 0) +
      this.swayX * 1.4 +
      meleePct * (this.meleeHeavySwing ? 1.15 : 0.92) +
      (weapon.isMelee ? inspectTwist + drawFrac * 1.4 : inspectPct * 0.85);
    this.viewModelRoot.rotation.z =
      (sliding ? -0.26 : 0) -
      this.swayX * 1.1 +
      meleePct * 0.65 +
      (weapon.isMelee ? -inspectPct * 0.45 : inspectTwist * 0.15);
    this.viewModelRoot.visible = this.localAlive && !(Boolean(weapon.hasScope) && this.adsBlend > 0.72);

    // First-person Grenade Throw Hand Choreography (wind-up -> pin/spoon -> forward whip)
    if (this.throwAnimTimer > 0 && this.localAlive) {
      this.grenadeHandGroup.visible = true;
      const t = 1 - this.throwAnimTimer / 0.36;
      const wind = t < 0.35 ? Math.sin((t / 0.35) * Math.PI * 0.5) : 1;
      const throwArc = t >= 0.35 ? (t - 0.35) / 0.65 : 0;
      const arc = Math.sin(t * Math.PI);
      this.grenadeHandGroup.position.set(
        -0.26 + wind * 0.08 + throwArc * 0.18,
        -0.3 + arc * 0.22 - throwArc * 0.08,
        -0.36 + wind * 0.08 - throwArc * 0.36
      );
      this.grenadeHandGroup.rotation.set(wind * 0.35 - throwArc * 1.45, -throwArc * 0.25, throwArc * 0.2);
    } else {
      this.grenadeHandGroup.visible = false;
    }

    // Interpolate remote operator rigs (crouch, tactical slide, and 3rd-person weapon recoil/melee!)
    for (const rig of this.remoteRigs.values()) {
      if (!rig.alive) continue;
      const prevX = rig.group.position.x;
      const prevZ = rig.group.position.z;
      rig.group.position.lerp(rig.targetPos, 1 - Math.exp(-16 * dt));
      const moved = Math.hypot(rig.group.position.x - prevX, rig.group.position.z - prevZ);

      let diff = rig.targetYaw - rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.group.rotation.y += diff * (1 - Math.exp(-16 * dt));

      rig.shootAnimTimer = Math.max(0, rig.shootAnimTimer - dt);
      const isMeleeRig = rig.heldWeaponId === 'knife';
      const shootFrac = rig.shootAnimTimer > 0 ? Math.sin((rig.shootAnimTimer / (isMeleeRig ? 0.28 : 0.14)) * Math.PI) : 0;

      if (rig.sliding) {
        rig.upperBody.position.y = THREE.MathUtils.damp(rig.upperBody.position.y, 0.42, 16, dt);
        rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, 0.68, 16, dt);
        rig.rightLeg.position.y = THREE.MathUtils.damp(rig.rightLeg.position.y, 0.36, 16, dt);
        rig.leftLeg.position.y = THREE.MathUtils.damp(rig.leftLeg.position.y, 0.36, 16, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 1.32, 16, dt);
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.82, 16, dt);

        if (moved > 0.01 && Math.random() < 0.42) {
          const dust = new THREE.Mesh(
            this.sparkGeo,
            new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.68 })
          );
          dust.position.set(
            rig.group.position.x + (Math.random() - 0.5) * 0.35,
            rig.group.position.y + 0.14,
            rig.group.position.z + (Math.random() - 0.5) * 0.35
          );
          this.scene.add(dust);
          this.sparks.push({
            mesh: dust,
            vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.1 + Math.random() * 0.8, (Math.random() - 0.5) * 2.2),
            gravity: 7,
            life: 0.24,
            maxLife: 0.24,
          });
        }
      } else {
        const targetBodyY = rig.crouching ? 0.62 : 0.86;
        rig.upperBody.position.y = THREE.MathUtils.damp(rig.upperBody.position.y, targetBodyY, 14, dt);
        rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, rig.targetPitch * 0.5, 14, dt);
        rig.rightLeg.position.y = THREE.MathUtils.damp(rig.rightLeg.position.y, rig.crouching ? 0.56 : 0.76, 14, dt);
        rig.leftLeg.position.y = THREE.MathUtils.damp(rig.leftLeg.position.y, rig.crouching ? 0.56 : 0.76, 14, dt);

        if (moved > 0.004) {
          rig.walkPhase += dt * (rig.sprinting ? 14 : 9);
          rig.leftLeg.rotation.x = Math.sin(rig.walkPhase) * 0.65;
          rig.rightLeg.rotation.x = -Math.sin(rig.walkPhase) * 0.65;
          rig.leftArm.rotation.x = -Math.sin(rig.walkPhase) * 0.3;
        } else {
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 12, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 12, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 12, dt);
        }
      }

      if (isMeleeRig) {
        rig.rightArm.rotation.x = -shootFrac * 1.15;
        rig.heldWeaponAnchor.rotation.x = shootFrac * 0.9;
        rig.heldWeaponAnchor.position.z = -0.35;
      } else {
        rig.rightArm.rotation.x = shootFrac * 0.22;
        rig.heldWeaponAnchor.rotation.x = shootFrac * 0.16;
        rig.heldWeaponAnchor.position.z = -0.35 + shootFrac * 0.05;
      }

      const targetScaleY = rig.crouching ? 0.78 : 1.0;
      rig.group.scale.y = THREE.MathUtils.damp(rig.group.scale.y, targetScaleY, 14, dt);

      if (rig.hitFlashTimer > 0) {
        rig.hitFlashTimer -= dt;
        rig.torsoMat.emissive.setHex(0xffffff);
        rig.torsoMat.emissiveIntensity = 0.8;
      } else {
        rig.torsoMat.emissive.setHex(0x000000);
        rig.torsoMat.emissiveIntensity = 0;
      }
    }

    if (now - this.lastNetSendAt >= 50) {
      this.lastNetSendAt = now;
      this.callbacks.onPlayerStateSend({
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        yaw: this.yaw,
        pitch: this.pitch,
        crouching,
        sliding,
        sprinting,
        ads: wantAds,
        weaponId: this.currentWeapon,
        skinId: this.currentSkin,
      });
    }

    if (now - this.lastHudSendAt >= 50) {
      this.lastHudSendAt = now;
      const grenadeReadyPct = Math.min(1, (now / 1000 - this.lastGrenadeAt) / 4.5);
      const lootChestNearby = Boolean(
        this.lootChestState &&
          !this.lootChestState.opened &&
          Math.hypot(this.pos.x - this.lootChestState.x, this.pos.z - this.lootChestState.z) <= 3.2
      );
      const spread =
        THREE.MathUtils.lerp(weapon.hipSpread, weapon.adsSpread, this.adsBlend) * (horizSpeed > 1.2 ? 1.35 : 1);
      this.callbacks.onHudUpdate({
        ammo: this.ammoMap[this.currentWeapon],
        magSize: weapon.magSize,
        reloading: this.reloading,
        ads: this.adsBlend > 0.65,
        sprinting,
        crouching,
        sliding,
        spread,
        pointerLocked: this.pointerLocked,
        grenadeCooldownPct: grenadeReadyPct,
        lootChestNearby,
      });
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.exitPointerLock();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.renderer.domElement.removeEventListener('touchstart', this.onTouchStartBound);
    this.renderer.domElement.removeEventListener('touchmove', this.onTouchMoveBound);
    this.renderer.domElement.removeEventListener('touchend', this.onTouchEndBound);

    this.clearRemoteRigs();
    this.clearGrenades();
    if (this.showcaseRig) this.showcaseRig.hpBarTex.dispose();
    if (this.ambientParticles) {
      this.scene.remove(this.ambientParticles);
      this.ambientParticles.geometry.dispose();
      (this.ambientParticles.material as THREE.Material).dispose();
    }
    this.ambientParticleTex?.dispose();
    for (const fd of this.fadeDecals) {
      this.scene.remove(fd.mesh);
      (fd.mesh.material as THREE.Material).dispose();
    }
    for (const bl of this.blastLights) {
      this.scene.remove(bl.light);
    }
    this.tracerGeo.dispose();
    this.sparkGeo.dispose();
    this.shardGeo.dispose();
    this.smokePuffGeo.dispose();
    this.lidGeo.dispose();
    this.craterGeo.dispose();
    this.ringGeo.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.weaponMatsCache.metalBump.dispose();
    this.weaponMatsCache.gripBump.dispose();
    this.concreteBump.dispose();
    this.skinTextureCache.forEach((t) => t.dispose());
    this.proceduralTextures.forEach((t) => t.dispose());
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
