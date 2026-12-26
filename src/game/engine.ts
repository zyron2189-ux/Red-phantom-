import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudio } from './audio';
import { buildCellScene, CellSceneObjects } from './sceneBuilder';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  BATTERY_DURATION_SECONDS,
  BATTERY_PICKUP_POS,
  BED_BOUNDS,
  BEST_TIME_STORAGE_KEY,
  BIG_HEAD_START_POS,
  BIG_HEAD_STOP_KILL_SECONDS,
  BOOK_LOOK_DISTANCE,
  CAGE_BOX_AUTO_RADIUS,
  CAGE_BOX_INTERACT_RADIUS,
  CAGE_BOX_POS,
  CAGE_HALF_SIZE,
  CAGE_POS,
  CORRIDOR_WIDTH,
  DOOR_WIDTH,
  DOOR_Z,
  DialogueSpeaker,
  FINAL_BATTERY_POS,
  FINAL_FUSE_POSITIONS,
  FINAL_PHANTOM_SPEED,
  FUSE2_PICKUP_POS,
  FUSE_BOX_AUTO_RADIUS,
  FUSE_BOX_INTERACT_RADIUS,
  FUSE_BOX_POS,
  FUSE_PICKUP_POS,
  GamePhase,
  GREEN_LIGHT_DURATION_SECONDS,
  HALF_D,
  HALF_W,
  HudSnapshot,
  ObjectiveState,
  PHANTOM_BREACH_HOLD_SECONDS,
  PHANTOM_BREACH_Z,
  PHANTOM_CATCH_DISTANCE,
  PHANTOM_CORRIDOR_SPEED,
  PHANTOM_DOOR_STOP_Z,
  PHANTOM_FREEZE_ANGLE_DEG,
  PHANTOM_ROOM_SPEED,
  PHANTOM_START_Z,
  PhantomZone,
  PICKUP_TOUCH_RADIUS,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  PLAYER_RUN_SPEED,
  PLAYER_SPEED,
  ROOM2_END_Z,
  ROOM2_HALF_W,
  ROOM2_START_Z,
  ROOM3_CENTER_Z,
  ROOM3_END_Z,
  ROOM3_HALF_W,
  ROOM3_START_Z,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_REFILL_PER_SEC,
} from './types';

function detectSoftwareGl(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function loadBestTime(): number {
  try {
    const raw = window.localStorage.getItem(BEST_TIME_STORAGE_KEY);
    const val = raw ? Number(raw) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveBestTime(seconds: number): void {
  try {
    window.localStorage.setItem(BEST_TIME_STORAGE_KEY, String(seconds));
  } catch {
    // ignore storage quota / privacy errors
  }
}

// Reusable scratch math objects (zero GC in render loop)
const _camForward = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _phantomTarget = new THREE.Vector3();
const _toPhantom = new THREE.Vector3();
const _bookTarget = new THREE.Vector3();
const _toBook = new THREE.Vector3();
const _moveRight = new THREE.Vector3();
const _moveForward = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _lookTarget = new THREE.Vector3();

const FREEZE_COS = Math.cos(THREE.MathUtils.degToRad(PHANTOM_FREEZE_ANGLE_DEG));

export class CellGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private objects: CellSceneObjects;
  private audio = new HorrorAudio();

  private torchSpot: THREE.SpotLight;
  private torchFill: THREE.PointLight;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsedTime = 0;
  private hudEmitAccum = 0;

  // Game state
  private phase: GamePhase = 'title';
  private battery = 100; // drains to 0 in exactly 60 seconds when torch is ON
  private torchOn = true;
  private survivedSeconds = 0;
  private bestSeconds = loadBestTime();
  private contextLost = false;

  // Objective & corridor pickup state
  private objective: ObjectiveState = 'find_fuse';
  private fuse1Collected = false;
  private fuse2Collected = false;
  private fusesInstalledCount = 0;
  private batteryCollected = false;
  private doorUnlocked = false;
  private greenLightTimer = 0;
  private nearFuseBox = false;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private lookingAtBook = false;
  private readingBook = false;

  // Player controls, run & stamina
  private playerX = 0.55;
  private playerZ = 1.65;
  private yaw = 0.14; // slight angle toward clock + door
  private pitch = -0.02;
  private targetYaw = 0.14;
  private targetPitch = -0.02;
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private walkBobPhase = 0;
  private runHeld = false;
  private stamina = 100;
  private isRunning = false;
  private runExhausted = false;

  // Big-Head Creature state (Room 2)
  private bigHeadX = BIG_HEAD_START_POS.x;
  private bigHeadZ = BIG_HEAD_START_POS.z;
  private bigHeadActive = false;
  private bigHeadStopTimer = 0;
  private bigHeadStepAccum = 0;
  private killedByBigHead = false;

  // Final Room 333 state
  private inFinalRoom = false;
  private finalGateClosed = false;
  private finalGateY = 3.3;
  private finalFusesCollected: [boolean, boolean, boolean] = [false, false, false];
  private finalFusesInstalled = 0;
  private finalBatteryCollected = false;
  private nearCageBox = false;
  private sisterFree = false;
  private cageDoorAngle = 0;
  private targetCageDoorAngle = 0;
  private sisterZOffset = 0;
  private endingDelayTimer = 0;
  private dialogueText: string | null = null;
  private dialogueSpeaker: DialogueSpeaker = null;
  private dialogueTimer = 0;
  private sisterCallCooldown = 0;

  // Phantom AI state
  private phantomX = 0;
  private phantomZ = PHANTOM_START_Z;
  private phantomZone: PhantomZone = 'corridor';
  private phantomFrozen = false;
  private phantomVisible = true;
  private breachTimer = 0;
  private rattleCooldown = 0;
  private doorOpenAngle = 0;
  private targetDoorAngle = 0;
  private stepAccum = 0;
  private stepSide = 1;
  private screenShake = 0;

  // Ambient timers
  private clockTickAccum = 0;
  private clockTock = false;
  private redBlinkTimer = 0;
  private redBlinkState = true;

  // Psychological horror timers (scarier, never harder)
  private silenceTimer = 0;
  private nextSilenceCooldown = 22;
  private flickerStagesTriggered: [boolean, boolean, boolean] = [false, false, false];
  private forcedFlickerOffTimer = 0;
  private rareStepCooldown = 50;
  private farWhisperCooldown = 14;
  private farWhisperTimer = 0;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer configured with software-WebGL guard and mobile performance cap
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x030203, 1);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & oppressive dark fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030203);
    this.scene.fog = new THREE.FogExp2(0x040203, 0.14);

    // Zero-dependency procedural studio environment at very low intensity for iron reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.09;
    pmrem.dispose();

    // Very faint cool-dark cell fill so silhouettes aren't flat #000 voids
    const hemi = new THREE.HemisphereLight(0x222633, 0x0b0708, 0.24);
    this.scene.add(hemi);

    // First-person camera (far clip increased for big Final Room 333)
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 46);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Torch SpotLight mounted to camera (slightly offset right like a handheld flashlight)
    this.torchSpot = new THREE.SpotLight(0xfff0d6, 9.2, 20, THREE.MathUtils.degToRad(26), 0.52, 1.35);
    this.torchSpot.position.set(0.14, -0.1, 0.02);
    this.torchSpot.target.position.set(0, -0.02, -5);
    this.torchSpot.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.torchSpot.shadow.mapSize.set(512, 512);
      this.torchSpot.shadow.bias = -0.0005;
      this.torchSpot.shadow.normalBias = 0.02;
    }
    this.camera.add(this.torchSpot);
    this.camera.add(this.torchSpot.target);

    // Subtle soft bounce right in front of the player when torch is on
    this.torchFill = new THREE.PointLight(0xf7e6cb, 0.72, 4.5, 1.8);
    this.torchFill.position.set(0.08, -0.06, -0.25);
    this.camera.add(this.torchFill);

    // Procedural textures & Cell 333 scene assembly
    this.textures = createProceduralTextures(this.renderer);
    this.objects = buildCellScene(this.textures, this.isSoftwareGl);
    this.scene.add(this.objects.root);

    this.applyCameraTransform(0);
    this.updatePhantomVisuals(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHud();
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.emitHud();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.lastTime = performance.now();
    this.emitHud();
    this.loop();
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.battery = 100;
    this.torchOn = true;
    this.survivedSeconds = 0;

    // Reset objective & pickups
    this.objective = 'find_fuse';
    this.fuse1Collected = false;
    this.fuse2Collected = false;
    this.fusesInstalledCount = 0;
    this.batteryCollected = false;
    this.doorUnlocked = false;
    this.greenLightTimer = 0;
    this.nearFuseBox = false;
    this.pickupNotice = null;
    this.pickupNoticeTimer = 0;
    this.lookingAtBook = false;
    this.readingBook = false;
    this.runHeld = false;
    this.stamina = 100;
    this.isRunning = false;
    this.runExhausted = false;

    // Reset Big-Head Creature waiting inside Second Room
    this.bigHeadX = BIG_HEAD_START_POS.x;
    this.bigHeadZ = BIG_HEAD_START_POS.z;
    this.bigHeadActive = false;
    this.bigHeadStopTimer = 0;
    this.bigHeadStepAccum = 0;
    this.killedByBigHead = false;

    // Reset Final Room 333 state
    this.inFinalRoom = false;
    this.finalGateClosed = false;
    this.finalGateY = 3.3;
    this.finalFusesCollected = [false, false, false];
    this.finalFusesInstalled = 0;
    this.finalBatteryCollected = false;
    this.nearCageBox = false;
    this.sisterFree = false;
    this.cageDoorAngle = 0;
    this.targetCageDoorAngle = 0;
    this.sisterZOffset = 0;
    this.endingDelayTimer = 0;
    this.dialogueText = null;
    this.dialogueSpeaker = null;
    this.dialogueTimer = 0;
    this.sisterCallCooldown = 0;

    // Reset horror scare timers
    this.silenceTimer = 0;
    this.nextSilenceCooldown = 20 + Math.random() * 14;
    this.flickerStagesTriggered = [false, false, false];
    this.forcedFlickerOffTimer = 0;
    this.rareStepCooldown = 46 + Math.random() * 14;
    this.farWhisperCooldown = 12 + Math.random() * 8;
    this.farWhisperTimer = 0;
    this.audio.setTotalSilence(false);

    this.objects.finalGateMesh.position.y = 3.3;
    this.objects.finalBatteryGroup.visible = true;
    this.objects.finalFuseGroups.forEach((fg) => {
      fg.visible = true;
    });
    this.objects.cageFuseMeshes.forEach((m) => {
      m.visible = false;
    });
    this.objects.cageDoorPivot.rotation.y = 0;
    this.objects.cagePadlockMesh.visible = true;
    this.objects.cageBoxLedMat.color.setHex(0xff2222);
    this.objects.cageBoxLedMat.emissive.setHex(0xff1111);
    this.objects.cageLight.color.setHex(0xffe4b5);
    this.objects.cageLight.intensity = 4.2;
    this.objects.cageBulbMat.color.setHex(0xfef3c7);
    this.objects.cageBulbMat.emissive.setHex(0xfde68a);
    this.objects.sisterGroup.position.set(CAGE_POS.x, 0.08, CAGE_POS.z + 0.15);
    this.objects.phantomGroup.visible = true;
    (this.scene.fog as THREE.FogExp2).density = 0.14;

    this.objects.batteryPickupGroup.visible = true;
    this.objects.fusePickupGroup.visible = true;
    this.objects.fuse2PickupGroup.visible = true;
    this.objects.fuseBoxInstalledMesh.visible = false;
    this.objects.fuseBoxInstalledMesh2.visible = false;
    this.objects.fuseBoxLedMat.color.setHex(0xff2222);
    this.objects.fuseBoxLedMat.emissive.setHex(0xff1111);
    this.objects.exitGlowLight.intensity = 0;
    this.objects.ceilingRedLight.color.setHex(0xff1e1e);
    this.objects.ceilingBulbMat.color.setHex(0xff2222);
    this.objects.ceilingBulbMat.emissive.setHex(0xff1616);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    // Reset player standing inside Cell 333 looking toward the door, clock, and corridor
    this.playerX = 0.55;
    this.playerZ = 1.65;
    this.yaw = 0.14;
    this.pitch = -0.02;
    this.targetYaw = 0.14;
    this.targetPitch = -0.02;
    this.joyX = 0;
    this.joyY = 0;
    this.walkBobPhase = 0;

    // Reset Phantom outside door down the dark corridor
    this.phantomX = -0.22;
    this.phantomZ = PHANTOM_START_Z;
    this.phantomZone = 'corridor';
    this.phantomFrozen = false;
    this.breachTimer = 0;
    this.rattleCooldown = 0;
    // Door opens ajar outward along left corridor wall so player can explore corridor for fuse
    this.doorOpenAngle = 1.32;
    this.targetDoorAngle = 1.32;
    this.stepAccum = 0;
    this.screenShake = 0;
    this.objects.padlockMesh.visible = true;
    this.objects.doorPivot.rotation.y = 1.32;

    this.audio.playTorchClick(true);
    this.updatePhantomVisuals(0);
    this.emitHud();
  }

  private getCarriedFuses(): number {
    if (this.inFinalRoom) {
      return this.getFinalFusesCollectedCount() - this.finalFusesInstalled;
    }
    const total = (this.fuse1Collected ? 1 : 0) + (this.fuse2Collected ? 1 : 0);
    return total - this.fusesInstalledCount;
  }

  private getFinalFusesCollectedCount(): number {
    return (
      (this.finalFusesCollected[0] ? 1 : 0) +
      (this.finalFusesCollected[1] ? 1 : 0) +
      (this.finalFusesCollected[2] ? 1 : 0)
    );
  }

  public placeFuse(): void {
    if (this.phase !== 'playing') return;
    if (this.inFinalRoom) {
      this.placeFinalFuse();
      return;
    }
    const carried = this.getCarriedFuses();
    if (carried <= 0 || this.doorUnlocked) return;
    this.audio.unlock();

    this.fusesInstalledCount += carried;
    if (this.fusesInstalledCount >= 1) {
      this.objects.fuseBoxInstalledMesh.visible = true;
    }
    if (this.fusesInstalledCount >= 2) {
      this.objects.fuseBoxInstalledMesh2.visible = true;
    }

    if (this.fusesInstalledCount < 2) {
      // Partial power: amber LED, still need 2nd fuse
      this.objects.fuseBoxLedMat.color.setHex(0xf59e0b);
      this.objects.fuseBoxLedMat.emissive.setHex(0xd97706);
      this.objective = 'find_fuse';
      this.nearFuseBox = false;
      this.audio.playFusePickup();
      this.showNotice('FUSE 1/2 — FIND 2ND');
      this.emitHud();
      return;
    }

    // Both fuses installed: unlock door + turn red light GREEN for 2 seconds!
    this.doorUnlocked = true;
    this.objective = 'enter_room333';
    this.nearFuseBox = false;
    this.greenLightTimer = GREEN_LIGHT_DURATION_SECONDS;

    this.objects.fuseBoxLedMat.color.setHex(0x22c55e);
    this.objects.fuseBoxLedMat.emissive.setHex(0x16a34a);

    // Swing iron door wide open and turn doorway exit glow green
    this.targetDoorAngle = 1.78;
    this.objects.padlockMesh.visible = false;
    this.objects.exitGlowLight.intensity = 2.6;
    this.screenShake = 0.45;

    // Turn ceiling light bright GREEN for 2 seconds
    this.objects.ceilingRedLight.color.setHex(0x22c55e);
    this.objects.ceilingBulbMat.color.setHex(0x4ade80);
    this.objects.ceilingBulbMat.emissive.setHex(0x22c55e);
    this.objects.ceilingRedLight.intensity = 5.4;
    this.objects.ceilingBulbMat.emissiveIntensity = 3.2;

    this.audio.playDoorUnlockOpen();
    this.showNotice('DOOR OPEN — ENTER ROOM 333');
    this.emitHud();
  }

  private placeFinalFuse(): void {
    const carried = this.getFinalFusesCollectedCount() - this.finalFusesInstalled;
    if (carried <= 0 || this.sisterFree) return;
    this.audio.unlock();

    this.finalFusesInstalled += carried;
    for (let i = 0; i < 3; i++) {
      this.objects.cageFuseMeshes[i].visible = i < this.finalFusesInstalled;
    }

    if (this.finalFusesInstalled < 3) {
      this.objects.cageBoxLedMat.color.setHex(0xf59e0b);
      this.objects.cageBoxLedMat.emissive.setHex(0xd97706);
      this.nearCageBox = false;
      this.audio.playFusePickup();
      this.showNotice(`CAGE FUSE ${this.finalFusesInstalled}/3`);
      this.emitHud();
      return;
    }

    // All 3 fuses placed! Cage opens, sister free, Phantom banished!
    this.sisterFree = true;
    this.nearCageBox = false;
    this.targetCageDoorAngle = -1.75;
    this.objects.cagePadlockMesh.visible = false;
    this.objects.cageBoxLedMat.color.setHex(0x22c55e);
    this.objects.cageBoxLedMat.emissive.setHex(0x16a34a);
    this.objects.cageLight.color.setHex(0x4ade80);
    this.objects.cageLight.intensity = 6.2;
    this.objects.cageBulbMat.color.setHex(0x86efac);
    this.objects.cageBulbMat.emissive.setHex(0x22c55e);
    this.objects.phantomGroup.visible = false;
    this.phantomFrozen = false;
    this.dialogueText = null;
    this.dialogueSpeaker = null;
    this.screenShake = 0.55;
    this.endingDelayTimer = 1.65;

    this.audio.playCageOpen();
    this.showNotice('CAGE OPEN — SISTER FREE');
    this.emitHud();
  }

  public playEndingGlitch(): void {
    this.audio.unlock();
    this.audio.playEndingGlitch();
  }

  public setRunning(active: boolean): void {
    this.runHeld = active;
  }

  private showNotice(text: string): void {
    this.pickupNotice = text;
    this.pickupNoticeTimer = 2.0;
  }

  public setReadingBook(reading: boolean): void {
    this.readingBook = reading;
    if (reading) {
      this.joyX = 0;
      this.joyY = 0;
      this.audio.unlock();
      this.audio.playPageTurn();
    } else {
      this.audio.playPageTurn();
    }
    this.emitHud();
  }

  public playPageTurn(): void {
    this.audio.unlock();
    this.audio.playPageTurn();
  }

  public toggleTorch(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (!this.torchOn && this.battery <= 0) {
      // Dead battery click
      this.audio.playTorchClick(false);
      return;
    }
    this.torchOn = !this.torchOn;
    this.audio.playTorchClick(this.torchOn);
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setJoystick(x: number, y: number): void {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public applyLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const sensitivity = 0.0046;
    this.targetYaw -= dx * sensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dy * sensitivity,
      THREE.MathUtils.degToRad(-58),
      THREE.MathUtils.degToRad(58),
    );
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.keys.add(e.code);
    if (e.code === 'KeyF' || e.code === 'Space') {
      if (this.phase === 'playing') {
        e.preventDefault();
        this.toggleTorch();
      }
    }
    if (e.code === 'KeyE') {
      if (
        this.phase === 'playing' &&
        (this.nearFuseBox || this.nearCageBox) &&
        this.getCarriedFuses() > 0
      ) {
        this.placeFuse();
      }
    }
    if (
      e.code === 'Enter' &&
      (this.phase === 'title' ||
        this.phase === 'gameover' ||
        this.phase === 'escaped' ||
        this.phase === 'ending')
    ) {
      this.startGame();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private loop(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsedTime += dt;

    this.update(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop());
    } else {
      this.frameId = requestAnimationFrame(() => this.loop());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    // 1. Ominous red blinking ceiling light (turns SOLID GREEN for 2 seconds when door opens)
    if (this.greenLightTimer > 0) {
      this.greenLightTimer = Math.max(0, this.greenLightTimer - dt);
      this.objects.ceilingRedLight.color.setHex(0x22c55e);
      this.objects.ceilingBulbMat.color.setHex(0x4ade80);
      this.objects.ceilingBulbMat.emissive.setHex(0x22c55e);
      this.objects.ceilingRedLight.intensity = 5.4;
      this.objects.ceilingBulbMat.emissiveIntensity = 3.2;
      if (this.greenLightTimer === 0) {
        // Restore red blinking light after 2 seconds
        this.objects.ceilingRedLight.color.setHex(0xff1e1e);
        this.objects.ceilingBulbMat.color.setHex(0xff2222);
        this.objects.ceilingBulbMat.emissive.setHex(0xff1616);
      }
    } else {
      this.redBlinkTimer -= dt;
      if (this.redBlinkTimer <= 0) {
        this.redBlinkState = !this.redBlinkState;
        if (this.redBlinkState) {
          this.redBlinkTimer = 0.55 + Math.random() * 0.95;
        } else {
          this.redBlinkTimer = Math.random() > 0.35 ? 0.14 + Math.random() * 0.25 : 0.65 + Math.random() * 0.45;
        }
      }
      const targetRed = this.phase === 'gameover' ? 7.2 : this.phase === 'escaped' ? 2.0 : this.redBlinkState ? 3.9 : 0.22;
      this.objects.ceilingRedLight.intensity = THREE.MathUtils.damp(
        this.objects.ceilingRedLight.intensity,
        targetRed,
        this.phase === 'gameover' ? 20 : 18,
        dt,
      );
      this.objects.ceilingBulbMat.emissiveIntensity = this.objects.ceilingRedLight.intensity * 0.68;
    }

    // Subtle bobbing/rotation for corridor & Room 333 pickups
    if (!this.batteryCollected) {
      this.objects.batteryPickupGroup.rotation.y += dt * 1.1;
      this.objects.batteryPickupGroup.position.y = 0.26 + Math.sin(this.elapsedTime * 2.6) * 0.04;
    }
    if (!this.finalBatteryCollected) {
      this.objects.finalBatteryGroup.rotation.y += dt * 1.15;
      this.objects.finalBatteryGroup.position.y = 0.26 + Math.sin(this.elapsedTime * 2.7 + 0.6) * 0.04;
    }
    if (!this.fuse1Collected) {
      this.objects.fusePickupGroup.rotation.y += dt * 1.3;
      this.objects.fusePickupGroup.position.y = 0.58 + Math.sin(this.elapsedTime * 3.1) * 0.045;
    }
    if (!this.fuse2Collected) {
      this.objects.fuse2PickupGroup.rotation.y += dt * 1.4;
      this.objects.fuse2PickupGroup.position.y = 0.7 + Math.sin(this.elapsedTime * 3.3 + 1.2) * 0.045;
    }
    for (let i = 0; i < 3; i++) {
      if (!this.finalFusesCollected[i]) {
        const fg = this.objects.finalFuseGroups[i];
        fg.rotation.y += dt * 1.35;
        fg.position.y = 0.68 + Math.sin(this.elapsedTime * 3.1 + i * 1.4) * 0.045;
      }
    }

    // Room 333 center red light mirrors flickering industrial mood
    this.objects.room3CenterLight.intensity = this.sisterFree
      ? 1.4
      : Math.max(1.2, this.objects.ceilingRedLight.intensity * 1.15);
    this.objects.room3BulbMat.emissiveIntensity = this.objects.room3CenterLight.intensity * 0.56;

    // Smoothly lower iron shutter behind player when entering Room 333
    const targetGateY = this.finalGateClosed ? 0 : 3.3;
    this.finalGateY = THREE.MathUtils.damp(this.finalGateY, targetGateY, 11, dt);
    this.objects.finalGateMesh.position.y = this.finalGateY;

    // Smoothly open cage door outward once all 3 fuses are installed
    this.cageDoorAngle = THREE.MathUtils.damp(this.cageDoorAngle, this.targetCageDoorAngle, 5.2, dt);
    this.objects.cageDoorPivot.rotation.y = this.cageDoorAngle;

    // Decay pickup notice banner
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer -= dt;
      if (this.pickupNoticeTimer <= 0) {
        this.pickupNotice = null;
      }
    }

    // 2. Wall clock tick-tock speeds up dramatically when Phantom is near
    const distClockPhantom = this.sisterFree
      ? 99
      : Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ);
    const clockDanger =
      this.phase === 'playing' ? THREE.MathUtils.clamp(1 - (distClockPhantom - 1.2) / 8.8, 0, 1) : 0;
    const clockInterval = 1.0 - clockDanger * 0.74; // 1.0s far -> 0.26s very close
    this.clockTickAccum += dt;
    if (this.clockTickAccum >= clockInterval) {
      this.clockTickAccum = 0;
      if (this.phase === 'playing') {
        this.audio.playClockTick(this.clockTock, clockDanger);
      }
      this.clockTock = !this.clockTock;
    }

    // 3. Smooth door angle (ajar / breach slam / fuse unlock wide open)
    this.doorOpenAngle = THREE.MathUtils.damp(this.doorOpenAngle, this.targetDoorAngle, 6.5, dt);
    this.objects.doorPivot.rotation.y = this.doorOpenAngle;

    // Decay screen shake
    this.screenShake = Math.max(0, this.screenShake - dt * 2.4);

    if (this.phase === 'title') {
      // Atmospheric slow breathing pan across Cell 333 toward clock, door & Phantom eyes
      this.yaw = 0.14 + Math.sin(this.elapsedTime * 0.28) * 0.16;
      this.pitch = -0.02 + Math.sin(this.elapsedTime * 0.19) * 0.03;
      this.torchSpot.intensity = 7.4;
      this.torchFill.intensity = 0.55;
      this.applyCameraTransform(0);
      this.doorOpenAngle = 0;
      this.targetDoorAngle = 0;
      this.objects.doorPivot.rotation.y = 0;
      // Phantom breathes eerily far down corridor on title screen
      this.phantomX = 0;
      this.phantomZ = -8.6;
      this.phantomZone = 'corridor';
      this.phantomFrozen = false;
      this.updatePhantomVisuals(dt);
      this.audio.updateTension(0.15, false, false, this.objects.ceilingRedLight.intensity, dt);
      return;
    }

    if (this.phase === 'escaped' || this.phase === 'ending') {
      this.torchSpot.intensity = this.phase === 'ending' ? 0 : 2.0;
      this.torchFill.intensity = this.phase === 'ending' ? 0 : 0.5;
      this.audio.updateTension(0, false, false, 0, dt);
      return;
    }

    if (this.phase === 'gameover') {
      // Lock camera directly onto whichever creature caught the player
      if (this.killedByBigHead) {
        _lookTarget.set(this.bigHeadX, 2.08, this.bigHeadZ);
      } else {
        _lookTarget.set(this.phantomX, 2.24, this.phantomZ);
      }
      this.camera.position.set(
        this.playerX + (Math.random() - 0.5) * 0.08,
        PLAYER_EYE_HEIGHT + (Math.random() - 0.5) * 0.08,
        this.playerZ + (Math.random() - 0.5) * 0.08,
      );
      this.camera.lookAt(_lookTarget);
      this.torchSpot.intensity = 1.6;
      this.torchFill.intensity = 0.3;
      this.audio.updateTension(1, false, false, this.objects.ceilingRedLight.intensity, dt);
      return;
    }

    if (this.readingBook) {
      // Keep ambience (breathing, low red buzz, soft distant heartbeat) alive while reading book
      const dist = Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ);
      const danger = THREE.MathUtils.clamp(1 - (dist - 1.2) / 9.0, 0, 1);
      this.audio.updateTension(danger * 0.6, true, true, this.objects.ceilingRedLight.intensity, dt);
      return;
    }

    // ── PLAYING STATE ────────────────────────────────────────────────────────
    this.survivedSeconds += dt;

    // Smooth look interpolation
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 18, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 18, dt);

    // Combine touch joystick + desktop keyboard WASD/Arrows
    let inX = this.joyX;
    let inY = this.joyY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inY -= 1;

    const mag = Math.hypot(inX, inY);
    if (mag > 1) {
      inX /= mag;
      inY /= mag;
    }

    // Determine running state from mobile RUN button OR desktop Shift key
    const wantsRun = this.runHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const movingFastEnough = mag > 0.32;
    if (this.stamina <= 0) {
      this.runExhausted = true;
    } else if (this.stamina >= 18) {
      this.runExhausted = false;
    }

    const canRun = wantsRun && movingFastEnough && this.stamina > 0 && !this.runExhausted;
    this.isRunning = canRun;

    if (canRun) {
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN_PER_SEC * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + STAMINA_REFILL_PER_SEC * dt);
    }

    // Subtle sprint FOV kick
    const targetFov = canRun ? 75 : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    const moveSpeed = canRun ? PLAYER_RUN_SPEED : PLAYER_SPEED;
    let moving = false;
    if (mag > 0.05) {
      moving = true;
      _moveForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _moveRight.crossVectors(_moveForward, _up).normalize();

      const dx = (_moveForward.x * inY + _moveRight.x * inX) * moveSpeed * dt;
      const dz = (_moveForward.z * inY + _moveRight.z * inX) * moveSpeed * dt;
      this.movePlayerWithCollision(dx, dz);
      this.walkBobPhase += dt * ((canRun ? 11.4 : 7.2) * Math.min(1, mag));
    }

    this.applyCameraTransform(moving ? Math.sin(this.walkBobPhase) * (canRun ? 0.068 : 0.045) : 0);

    // Torch battery drains linearly in exactly 60 seconds while ON
    if (this.torchOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - (100 / BATTERY_DURATION_SECONDS) * dt);
      if (this.battery <= 0) {
        this.battery = 0;
        this.torchOn = false;
        this.audio.playTorchClick(false);
      }
    }

    // Torch intensity: 3 distinct dropout flickers before battery finishes (15%, 10%, 5%)
    // Each flicker drops light to pitch black briefly and lets Phantom take 1 spooky step closer
    if (this.forcedFlickerOffTimer > 0) {
      this.forcedFlickerOffTimer = Math.max(0, this.forcedFlickerOffTimer - dt);
    }
    if (this.torchOn && this.battery > 0) {
      const thresholds: readonly [number, number, number] = [15, 10, 5];
      for (let i = 0; i < 3; i++) {
        if (!this.flickerStagesTriggered[i] && this.battery <= thresholds[i]) {
          this.flickerStagesTriggered[i] = true;
          this.forcedFlickerOffTimer = 0.28;
          this.audio.playTorchClick(false);
          if (!this.sisterFree) {
            this.phantomTakeOneStep(0.68, 0.58);
          }
          this.screenShake = Math.max(this.screenShake, 0.14);
          break;
        }
      }
    }

    // Torch intensity with low-battery stutter and forced 3-flicker blackouts
    if (this.torchOn && this.battery > 0 && this.forcedFlickerOffTimer <= 0) {
      let flicker = 1.0;
      if (this.battery < 20) {
        const lowRatio = 1 - this.battery / 20;
        const jitter = Math.sin(this.elapsedTime * 29) * Math.sin(this.elapsedTime * 13);
        if (jitter > 0.45 - lowRatio * 0.35) {
          flicker = 0.25;
        } else {
          flicker = 0.72 + (1 - lowRatio) * 0.28;
        }
      }
      this.torchSpot.intensity = 9.4 * flicker;
      this.torchFill.intensity = 0.78 * flicker;
    } else {
      this.torchSpot.intensity = 0;
      this.torchFill.intensity = 0;
    }

    // Smoothly loosen fog slightly inside big Final Room 333 so Phantom & corner cage stay readable
    const fog = this.scene.fog as THREE.FogExp2;
    const targetFog = this.inFinalRoom ? 0.068 : 0.14;
    fog.density = THREE.MathUtils.damp(fog.density, targetFog, 2.2, dt);

    // Check corridor pickups, fuse box interaction, and Final Room 333 progression
    this.updateObjectives(dt);

    // Update sister animation in corner cage
    this.updateSisterVisuals(dt);

    // After freeing sister, hold 1.65s so player sees cage open before cutting to black ending
    if (this.sisterFree) {
      this.endingDelayTimer -= dt;
      if (this.endingDelayTimer <= 0) {
        this.audio.setTotalSilence(false);
        this.phase = 'ending';
        const rounded = Math.floor(this.survivedSeconds);
        if (rounded > this.bestSeconds) {
          this.bestSeconds = rounded;
          saveBestTime(rounded);
        }
        this.emitHud();
        return;
      }
    }

    // ── MAIN RULE:
    // Outside Final Room 333: Phantom moves ONLY when torch is OFF or player not looking at him.
    // Inside Final Room 333: Phantom moves ONLY when torch is OFF.
    if (!this.sisterFree) {
      this.updatePhantomAI(dt);
      this.updatePhantomVisuals(dt);
    }

    // ── HORROR EVENTS (pure terror, never makes game harder) ─────────────────
    this.updateHorrorEvents(dt);

    // ── BIG-HEAD CREATURE (Room 2): Chases player; run continuously = safe; stop/walk slow 3s = GAME OVER
    if (!this.inFinalRoom) {
      this.updateBigHeadAI(dt);
      this.updateBigHeadVisuals(dt);
    }

    // Check if player is looking directly at the CELL 333 book on the bed
    this.lookingAtBook = !this.inFinalRoom && this.checkLookingAtBook();

    // Update tension audio (breathing, dynamic heartbeat, red light buzz)
    const distPhantom = this.sisterFree
      ? 99
      : Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ);
    const distBH = this.bigHeadActive
      ? Math.hypot(this.playerX - this.bigHeadX, this.playerZ - this.bigHeadZ)
      : 99;
    const minDangerDist = Math.min(distPhantom, distBH);
    const danger = THREE.MathUtils.clamp(1 - (minDangerDist - 1.2) / 9.0, 0, 1);
    this.audio.updateTension(danger, this.phantomFrozen, true, this.objects.ceilingRedLight.intensity, dt);

    // Emit React HUD snapshot throttled (~12 fps) so React never fights WebGL loop
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private checkLookingAtBook(): boolean {
    if (this.phase !== 'playing' || this.readingBook) return false;
    this.camera.getWorldPosition(_camPos);
    this.camera.getWorldDirection(_camForward).normalize();
    this.objects.bookTargetPoint.getWorldPosition(_bookTarget);

    _toBook.subVectors(_bookTarget, _camPos);
    const dist = _toBook.length();
    if (dist > BOOK_LOOK_DISTANCE || dist < 0.001) return false;
    _toBook.divideScalar(dist);

    return _camForward.dot(_toBook) >= Math.cos(THREE.MathUtils.degToRad(24));
  }

  private updateObjectives(dt: number): void {
    // 1. Battery pickup in corridor (touching it refills torch battery full)
    if (!this.batteryCollected) {
      const dBat = Math.hypot(this.playerX - BATTERY_PICKUP_POS.x, this.playerZ - BATTERY_PICKUP_POS.z);
      if (dBat <= PICKUP_TOUCH_RADIUS) {
        this.batteryCollected = true;
        this.battery = 100;
        this.flickerStagesTriggered = [false, false, false];
        this.objects.batteryPickupGroup.visible = false;
        this.audio.playBatteryRefill();
        this.showNotice('BATTERY FULL');
        this.emitHud();
      }
    }

    // 1B. Spare battery inside Final Room 333
    if (!this.finalBatteryCollected) {
      const dBat2 = Math.hypot(this.playerX - FINAL_BATTERY_POS.x, this.playerZ - FINAL_BATTERY_POS.z);
      if (dBat2 <= PICKUP_TOUCH_RADIUS + 0.1) {
        this.finalBatteryCollected = true;
        this.battery = 100;
        this.flickerStagesTriggered = [false, false, false];
        this.objects.finalBatteryGroup.visible = false;
        this.audio.playBatteryRefill();
        this.showNotice('BATTERY FULL');
        this.emitHud();
      }
    }

    // 2. First fuse near end of corridor
    if (!this.fuse1Collected) {
      const dFuse1 = Math.hypot(this.playerX - FUSE_PICKUP_POS.x, this.playerZ - FUSE_PICKUP_POS.z);
      if (dFuse1 <= PICKUP_TOUCH_RADIUS) {
        this.fuse1Collected = true;
        this.objects.fusePickupGroup.visible = false;
        const count = (this.fuse1Collected ? 1 : 0) + (this.fuse2Collected ? 1 : 0);
        if (!this.inFinalRoom) {
          this.objective = count >= 2 ? 'put_fuse' : 'find_fuse';
        }
        this.audio.playFusePickup();
        this.showNotice(count >= 2 ? 'BOTH FUSES FOUND' : 'FUSE 1/2 FOUND');
        this.emitHud();
      }
    }

    // 3. Second fuse hidden behind Big-Head Creature in Second Room
    if (!this.fuse2Collected) {
      const dFuse2 = Math.hypot(this.playerX - FUSE2_PICKUP_POS.x, this.playerZ - FUSE2_PICKUP_POS.z);
      if (dFuse2 <= PICKUP_TOUCH_RADIUS + 0.15) {
        this.fuse2Collected = true;
        this.objects.fuse2PickupGroup.visible = false;
        const count = (this.fuse1Collected ? 1 : 0) + (this.fuse2Collected ? 1 : 0);
        if (!this.inFinalRoom) {
          this.objective = count >= 2 ? 'put_fuse' : 'find_fuse';
        }
        this.audio.playFusePickup();
        this.showNotice(count >= 2 ? 'BOTH FUSES FOUND' : 'FUSE 1/2 FOUND');
        this.emitHud();
      }
    }

    // 4. Fuse box near door inside Cell 333
    const carriedCell =
      (this.fuse1Collected ? 1 : 0) + (this.fuse2Collected ? 1 : 0) - this.fusesInstalledCount;
    if (!this.inFinalRoom && carriedCell > 0 && !this.doorUnlocked) {
      const dBox = Math.hypot(this.playerX - FUSE_BOX_POS.x, this.playerZ - FUSE_BOX_POS.z);
      this.nearFuseBox = dBox <= FUSE_BOX_INTERACT_RADIUS;
      if (dBox <= FUSE_BOX_AUTO_RADIUS) {
        this.placeFuse();
      }
    } else {
      this.nearFuseBox = false;
    }

    // 5. Enter Final Room 333 through archway at back of Room 2
    if (!this.inFinalRoom && this.playerZ < ROOM3_START_Z - 0.55) {
      this.inFinalRoom = true;
      this.finalGateClosed = true;
      this.bigHeadActive = false;
      this.bigHeadStopTimer = 0;
      this.objective = 'final_fuses';

      // Position Phantom standing right in the middle of Room 333
      this.phantomX = 0;
      this.phantomZ = ROOM3_CENTER_Z;
      this.phantomZone = 'room';
      this.phantomFrozen = this.torchOn && this.battery > 0;
      this.objects.phantomGroup.visible = true;
      this.updatePhantomVisuals(0);

      // Show Phantom entrance dialogue
      this.dialogueSpeaker = 'phantom';
      this.dialogueText = 'Your sister is in my hand.';
      this.dialogueTimer = 4.2;
      this.sisterCallCooldown = 0.8;

      this.screenShake = 0.65;
      this.audio.playGateSlam();
      this.audio.playPhantomEncounter();
      this.emitHud();
    }

    // 6. Final Room 333 dialogue rotation & 3-fuse cage fight
    if (this.inFinalRoom && !this.sisterFree) {
      if (this.dialogueTimer > 0) {
        this.dialogueTimer -= dt;
        if (this.dialogueTimer <= 0) {
          this.dialogueText = null;
          this.dialogueSpeaker = null;
        }
      } else {
        this.sisterCallCooldown -= dt;
        if (this.sisterCallCooldown <= 0) {
          this.dialogueSpeaker = 'sister';
          this.dialogueText = "Brother, don't turn off the torch!";
          this.dialogueTimer = 4.2;
          this.sisterCallCooldown = 8.0;
        }
      }

      // 3 final fuses around Room 333
      for (let i = 0; i < 3; i++) {
        if (!this.finalFusesCollected[i]) {
          const fp = FINAL_FUSE_POSITIONS[i];
          const df = Math.hypot(this.playerX - fp.x, this.playerZ - fp.z);
          if (df <= PICKUP_TOUCH_RADIUS + 0.15) {
            this.finalFusesCollected[i] = true;
            this.objects.finalFuseGroups[i].visible = false;
            const c = this.getFinalFusesCollectedCount();
            this.audio.playFusePickup();
            this.showNotice(c >= 3 ? 'ALL 3 FUSES — OPEN CAGE' : `FUSE ${c}/3 FOUND`);
            this.emitHud();
          }
        }
      }

      // Cage fuse console beside sister's cage
      const carriedFinal = this.getFinalFusesCollectedCount() - this.finalFusesInstalled;
      if (carriedFinal > 0) {
        const dCage = Math.hypot(this.playerX - CAGE_BOX_POS.x, this.playerZ - CAGE_BOX_POS.z);
        this.nearCageBox = dCage <= CAGE_BOX_INTERACT_RADIUS;
        if (dCage <= CAGE_BOX_AUTO_RADIUS) {
          this.placeFinalFuse();
        }
      } else {
        this.nearCageBox = false;
      }
    }
  }

  private updateSisterVisuals(dt: number): void {
    if (this.sisterFree) {
      // Sister steps forward out of the open cage in relief
      this.sisterZOffset = Math.min(1.85, this.sisterZOffset + dt * 1.15);
      this.objects.sisterGroup.position.set(
        CAGE_POS.x,
        0.08,
        CAGE_POS.z + 0.15 + this.sisterZOffset,
      );
      this.objects.sisterLeftArm.rotation.x = THREE.MathUtils.damp(
        this.objects.sisterLeftArm.rotation.x,
        -0.15,
        6,
        dt,
      );
      this.objects.sisterRightArm.rotation.x = THREE.MathUtils.damp(
        this.objects.sisterRightArm.rotation.x,
        -0.15,
        6,
        dt,
      );
      this.objects.sisterHead.rotation.z = Math.sin(this.elapsedTime * 3.0) * 0.04;
    } else {
      // Calling desperately from inside the cage
      const wave = Math.sin(this.elapsedTime * 4.4);
      this.objects.sisterLeftArm.rotation.x = -1.05 + wave * 0.22;
      this.objects.sisterRightArm.rotation.x = -1.05 - wave * 0.22;
      this.objects.sisterHead.rotation.y = Math.atan2(
        this.playerX - CAGE_POS.x,
        this.playerZ - CAGE_POS.z,
      ) * 0.55;
      this.objects.sisterHead.rotation.z = Math.sin(this.elapsedTime * 2.4) * 0.06;
    }
  }

  private movePlayerWithCollision(dx: number, dz: number): void {
    const doorwayHalfClear = DOOR_WIDTH / 2 - PLAYER_RADIUS * 0.45;
    const archHalfClear = CORRIDOR_WIDTH / 2 - PLAYER_RADIUS - 0.08;
    const minCorridorX = -CORRIDOR_WIDTH / 2 + PLAYER_RADIUS + 0.08;
    const maxCorridorX = CORRIDOR_WIDTH / 2 - PLAYER_RADIUS - 0.08;
    const minRoomX = -HALF_W + PLAYER_RADIUS + 0.08;
    const maxRoomX = HALF_W - PLAYER_RADIUS - 0.08;
    const minRoom2X = -ROOM2_HALF_W + PLAYER_RADIUS + 0.08;
    const maxRoom2X = ROOM2_HALF_W - PLAYER_RADIUS - 0.08;
    const minRoom3X = -ROOM3_HALF_W + PLAYER_RADIUS + 0.12;
    const maxRoom3X = ROOM3_HALF_W - PLAYER_RADIUS - 0.12;
    const maxRoomZ = HALF_D - PLAYER_RADIUS - 0.08;
    const minRoom3Z = ROOM3_END_Z + PLAYER_RADIUS + 0.16;

    // Determine X clamp bounds across Cell 333 / Door Slot / Corridor / Arch 2 / Room 2 / Arch 3 / Room 333
    const wallBandHalf = 0.28;
    const inDoorSlot =
      Math.abs(this.playerZ - DOOR_Z) < wallBandHalf &&
      Math.abs(this.playerX) <= doorwayHalfClear + 0.12;
    const inArchSlot =
      Math.abs(this.playerZ - ROOM2_START_Z) < wallBandHalf &&
      Math.abs(this.playerX) <= archHalfClear + 0.14;
    const inArch3Slot =
      !this.finalGateClosed &&
      Math.abs(this.playerZ - ROOM3_START_Z) < wallBandHalf &&
      Math.abs(this.playerX) <= archHalfClear + 0.14;

    let tryX = this.playerX + dx;
    if (inDoorSlot) {
      tryX = THREE.MathUtils.clamp(tryX, -doorwayHalfClear, doorwayHalfClear);
    } else if (inArchSlot || inArch3Slot) {
      tryX = THREE.MathUtils.clamp(tryX, -archHalfClear, archHalfClear);
    } else if (this.playerZ < ROOM3_START_Z) {
      tryX = THREE.MathUtils.clamp(tryX, minRoom3X, maxRoom3X);
    } else if (this.playerZ < ROOM2_START_Z) {
      tryX = THREE.MathUtils.clamp(tryX, minRoom2X, maxRoom2X);
    } else if (this.playerZ < DOOR_Z) {
      tryX = THREE.MathUtils.clamp(tryX, minCorridorX, maxCorridorX);
    } else {
      tryX = THREE.MathUtils.clamp(tryX, minRoomX, maxRoomX);
    }
    if (!this.collidesBed(tryX, this.playerZ) && !this.collidesCage(tryX, this.playerZ)) {
      this.playerX = tryX;
    }

    // Z movement with wall checks across Door 1, Arch 2, and Arch 3 (shutter gate)
    const maxZ = this.finalGateClosed ? ROOM3_START_Z - PLAYER_RADIUS - 0.18 : maxRoomZ;
    let tryZ = THREE.MathUtils.clamp(this.playerZ + dz, minRoom3Z, maxZ);

    const entersDoorFromRoom = this.playerZ >= DOOR_Z + wallBandHalf && tryZ < DOOR_Z + wallBandHalf;
    const entersDoorFromCorr = this.playerZ <= DOOR_Z - wallBandHalf && tryZ > DOOR_Z - wallBandHalf;
    if ((entersDoorFromRoom || entersDoorFromCorr) && Math.abs(this.playerX) > doorwayHalfClear) {
      tryZ = entersDoorFromRoom ? DOOR_Z + wallBandHalf : DOOR_Z - wallBandHalf;
    }

    const entersArchFromRoom2 =
      this.playerZ <= ROOM2_START_Z - wallBandHalf && tryZ > ROOM2_START_Z - wallBandHalf;
    if (entersArchFromRoom2 && Math.abs(this.playerX) > archHalfClear) {
      tryZ = ROOM2_START_Z - wallBandHalf;
    }

    const entersArch3FromRoom2 =
      this.playerZ >= ROOM3_START_Z + wallBandHalf && tryZ < ROOM3_START_Z + wallBandHalf;
    if (entersArch3FromRoom2 && Math.abs(this.playerX) > archHalfClear) {
      tryZ = ROOM3_START_Z + wallBandHalf;
    }

    if (!this.collidesBed(this.playerX, tryZ) && !this.collidesCage(this.playerX, tryZ)) {
      this.playerZ = tryZ;
    }
  }

  private collidesCage(x: number, z: number): boolean {
    const r = PLAYER_RADIUS;
    return (
      x + r > CAGE_POS.x - CAGE_HALF_SIZE - 0.08 &&
      x - r < CAGE_POS.x + CAGE_HALF_SIZE + 0.08 &&
      z + r > CAGE_POS.z - CAGE_HALF_SIZE - 0.08 &&
      z - r < CAGE_POS.z + CAGE_HALF_SIZE + 0.08
    );
  }

  private collidesBed(x: number, z: number): boolean {
    const r = PLAYER_RADIUS;
    return (
      x + r > BED_BOUNDS.minX &&
      x - r < BED_BOUNDS.maxX &&
      z + r > BED_BOUNDS.minZ &&
      z - r < BED_BOUNDS.maxZ
    );
  }

  private applyCameraTransform(bobY: number): void {
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.14 : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.14 : 0;
    this.camera.position.set(this.playerX + shakeX, PLAYER_EYE_HEIGHT + bobY + shakeY, this.playerZ);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private checkPlayerTorchOnPhantom(): { visible: boolean; frozen: boolean } {
    this.camera.getWorldPosition(_camPos);
    this.camera.getWorldDirection(_camForward).normalize();
    this.objects.phantomTargetPoint.getWorldPosition(_phantomTarget);

    _toPhantom.subVectors(_phantomTarget, _camPos);
    const dist = _toPhantom.length();
    if (dist < 0.001) return { visible: true, frozen: this.torchOn && this.battery > 0 };
    _toPhantom.divideScalar(dist);

    const dot = _camForward.dot(_toPhantom);
    // Visible in broad camera view even if torch off
    const inBroadView = dot > Math.cos(THREE.MathUtils.degToRad(55));

    // Line-of-sight check if Phantom is still behind the solid iron door wall (z < DOOR_Z)
    let hasLineOfSight = true;
    if (this.phantomZ < DOOR_Z - 0.05 && this.doorOpenAngle < 0.35) {
      // Intersect ray with door plane z = DOOR_Z
      if (Math.abs(_toPhantom.z) < 0.001) {
        hasLineOfSight = false;
      } else {
        const t = (DOOR_Z - _camPos.z) / _toPhantom.z;
        if (t > 0 && t < dist) {
          const hitX = _camPos.x + _toPhantom.x * t;
          const hitY = _camPos.y + _toPhantom.y * t;
          // Must pass through the doorway opening & above lower solid panel
          if (Math.abs(hitX) > 0.72 || hitY < 1.15 || hitY > 2.55) {
            hasLineOfSight = false;
          }
        }
      }
    }

    const visible = inBroadView && hasLineOfSight;
    const inTorchCone = dot >= FREEZE_COS;
    const frozen = this.torchOn && this.battery > 0 && inTorchCone && hasLineOfSight;
    return { visible, frozen };
  }

  private updatePhantomAI(dt: number): void {
    // ── FINAL ROOM 333 RULE: Phantom moves ONLY when torch is OFF ────────────
    if (this.inFinalRoom) {
      const torchActive = this.torchOn && this.battery > 0;
      this.phantomFrozen = torchActive;
      this.phantomVisible = true;
      if (torchActive) {
        return;
      }

      const dx = this.playerX - this.phantomX;
      const dz = this.playerZ - this.phantomZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= PHANTOM_CATCH_DISTANCE) {
        this.killedByBigHead = false;
        this.triggerGameOver();
        return;
      }

      const step = FINAL_PHANTOM_SPEED * dt;
      const nx = this.phantomX + (dx / dist) * step;
      const nz = this.phantomZ + (dz / dist) * step;
      this.phantomX = THREE.MathUtils.clamp(nx, -ROOM3_HALF_W + 0.55, ROOM3_HALF_W - 0.55);
      this.phantomZ = THREE.MathUtils.clamp(nz, ROOM3_END_Z + 0.55, ROOM3_START_Z - 0.55);

      this.stepAccum += step;
      if (this.stepAccum >= 0.8) {
        this.stepAccum = 0;
        this.stepSide *= -1;
        this.audio.playPhantomStep(THREE.MathUtils.clamp(1 - dist / 10, 0.35, 1.0));
      }
      if (Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ) <= PHANTOM_CATCH_DISTANCE) {
        this.killedByBigHead = false;
        this.triggerGameOver();
      }
      return;
    }

    const { visible, frozen } = this.checkPlayerTorchOnPhantom();
    this.phantomVisible = visible;
    this.phantomFrozen = frozen;

    // Slight escalating pace after 25s survived so tension never plateaus
    const speedRamp = 1 + Math.min(0.45, this.survivedSeconds / 90);

    // If torch is ON and aimed at him → FREEZE instantly!
    if (frozen) {
      return;
    }

    // If the player steps out into the corridor, Phantom stalks directly toward player inside corridor
    if (this.playerZ < DOOR_Z - 0.15) {
      const dx = this.playerX - this.phantomX;
      const dz = this.playerZ - this.phantomZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= PHANTOM_CATCH_DISTANCE) {
        this.triggerGameOver();
        return;
      }
      const step = PHANTOM_CORRIDOR_SPEED * 1.18 * speedRamp * dt;
      this.phantomX = THREE.MathUtils.clamp(
        this.phantomX + (dx / dist) * step,
        -CORRIDOR_WIDTH / 2 + 0.45,
        CORRIDOR_WIDTH / 2 - 0.45,
      );
      this.phantomZ = THREE.MathUtils.clamp(
        this.phantomZ + (dz / dist) * step,
        ROOM2_START_Z + 0.5,
        DOOR_Z - 0.18,
      );
      this.phantomZone = 'corridor';
      this.stepAccum += step;
      if (this.stepAccum >= 0.85) {
        this.stepAccum = 0;
        this.stepSide *= -1;
        this.audio.playPhantomStep(THREE.MathUtils.clamp(1 - dist / 8, 0.3, 1.0));
      }
      if (Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ) <= PHANTOM_CATCH_DISTANCE) {
        this.triggerGameOver();
      }
      return;
    }

    if (this.phantomZone === 'corridor') {
      this.phantomZ += PHANTOM_CORRIDOR_SPEED * speedRamp * dt;
      this.phantomX = THREE.MathUtils.damp(this.phantomX, 0, 4, dt);

      this.stepAccum += PHANTOM_CORRIDOR_SPEED * speedRamp * dt;
      if (this.stepAccum >= 0.95) {
        this.stepAccum = 0;
        this.stepSide *= -1;
        const distNorm = THREE.MathUtils.clamp(1 - (DOOR_Z - this.phantomZ) / 9, 0.2, 0.85);
        this.audio.playPhantomStep(distNorm * 0.75);
      }

      if (this.phantomZ >= PHANTOM_DOOR_STOP_Z) {
        this.phantomZ = PHANTOM_DOOR_STOP_Z;
        // Door is already ajar so he slips directly into Cell 333 after a brief menacing pause
        this.phantomZone = 'doorway';
        this.breachTimer = 0;
        this.rattleCooldown = 0;
      }
      return;
    }

    if (this.phantomZone === 'doorway') {
      this.breachTimer += dt;
      this.rattleCooldown -= dt;
      if (this.rattleCooldown <= 0) {
        this.rattleCooldown = 0.52;
        this.screenShake = Math.max(this.screenShake, 0.32);
        this.audio.playDoorRattle();
      }

      if (this.breachTimer >= PHANTOM_BREACH_HOLD_SECONDS) {
        this.phantomZone = 'room';
        this.phantomX = 0;
        this.phantomZ = PHANTOM_BREACH_Z;
        this.targetDoorAngle = this.doorUnlocked ? 1.78 : 1.56;
        this.screenShake = 0.78;
        this.audio.playDoorBreach();
        this.emitHud();
      }
      return;
    }

    // Inside Cell 333: pursue the player directly (steering slightly around bed)
    const dx = this.playerX - this.phantomX;
    const dz = this.playerZ - this.phantomZ;
    const dist = Math.hypot(dx, dz);

    if (dist <= PHANTOM_CATCH_DISTANCE) {
      this.triggerGameOver();
      return;
    }

    let dirX = dx / dist;
    let dirZ = dz / dist;

    // Gentle avoidance around the bed so Phantom never clips awkwardly through it
    const step = PHANTOM_ROOM_SPEED * speedRamp * dt;
    let nextX = this.phantomX + dirX * step;
    let nextZ = this.phantomZ + dirZ * step;

    const pR = 0.35;
    if (
      nextX - pR < BED_BOUNDS.maxX &&
      nextX + pR > BED_BOUNDS.minX &&
      nextZ - pR < BED_BOUNDS.maxZ &&
      nextZ + pR > BED_BOUNDS.minZ
    ) {
      // Slide along X edge of bed toward player
      dirX = Math.max(0.4, Math.abs(dirX));
      nextX = this.phantomX + dirX * step;
      nextZ = this.phantomZ + dirZ * step * 0.7;
    }

    this.phantomX = THREE.MathUtils.clamp(nextX, -HALF_W + 0.45, HALF_W - 0.45);
    this.phantomZ = THREE.MathUtils.clamp(nextZ, -HALF_D + 0.35, HALF_D - 0.45);

    this.stepAccum += step;
    if (this.stepAccum >= 0.78) {
      this.stepAccum = 0;
      this.stepSide *= -1;
      const distNorm = THREE.MathUtils.clamp(1 - dist / 6.5, 0.35, 1.0);
      this.audio.playPhantomStep(distNorm);
    }

    if (Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ) <= PHANTOM_CATCH_DISTANCE) {
      this.triggerGameOver();
    }
  }

  private updatePhantomVisuals(dt: number): void {
    this.objects.phantomGroup.position.set(this.phantomX, 0, this.phantomZ);

    // Always turn torso eerily toward the player
    const faceAngle = Math.atan2(this.playerX - this.phantomX, this.playerZ - this.phantomZ);
    this.objects.phantomGroup.rotation.y = faceAngle;

    if (this.phantomFrozen && this.phase === 'playing') {
      // Completely rigid & unnaturally frozen when torch hits him
      return;
    }

    // Eerie slow sway, head twitch & heavy stride animation when moving
    const sway = Math.sin(this.elapsedTime * 2.1);
    const twitch = Math.sin(this.elapsedTime * 11.7) > 0.94 ? 0.16 : 0;
    const isMoving = this.phase === 'playing' && !this.phantomFrozen && this.phantomZone !== 'doorway';
    const stride = isMoving ? Math.sin(this.elapsedTime * 6.8) * 0.24 : 0;

    this.objects.phantomHead.rotation.z = 0.08 * sway + twitch;
    this.objects.phantomHead.rotation.x = 0.06 + (this.phantomZone === 'doorway' ? 0.18 : 0);
    this.objects.phantomLeftLeg.rotation.x = stride;
    this.objects.phantomRightLeg.rotation.x = -stride;
    this.objects.phantomLeftArm.rotation.x = -stride * 0.65 + (this.phantomZone === 'doorway' ? -0.85 : 0);
    this.objects.phantomRightArm.rotation.x = stride * 0.65 + (this.phantomZone === 'doorway' ? -0.85 : 0);
    this.objects.phantomLeftArm.rotation.z = 0.06 + Math.abs(sway) * 0.04;
    this.objects.phantomRightArm.rotation.z = -0.06 - Math.abs(sway) * 0.04;

    // Slight breathing pulse on red eye glow
    this.objects.phantomEyeLight.intensity = THREE.MathUtils.damp(
      this.objects.phantomEyeLight.intensity,
      this.phantomZone === 'room' ? 1.55 : 0.95 + Math.sin(this.elapsedTime * 5) * 0.2,
      8,
      dt || 0.016,
    );
  }

  private updateBigHeadAI(dt: number): void {
    // Awakens when player enters the Second Room
    if (!this.bigHeadActive) {
      if (this.playerZ < ROOM2_START_Z + 0.35) {
        this.bigHeadActive = true;
        this.bigHeadStopTimer = 0;
        this.screenShake = 0.55;
        this.audio.playBigHeadRoar();
        this.emitHud();
      }
      return;
    }

    // Rule: If player keeps running continuously, he CANNOT catch!
    // If player stops or walks slow for 3 seconds, he catches player -> GAME OVER.
    if (this.isRunning) {
      this.bigHeadStopTimer = Math.max(0, this.bigHeadStopTimer - dt * 2.2);
    } else {
      this.bigHeadStopTimer += dt;
      if (this.bigHeadStopTimer >= BIG_HEAD_STOP_KILL_SECONDS) {
        this.killedByBigHead = true;
        this.triggerGameOver();
        return;
      }
    }

    const dx = this.playerX - this.bigHeadX;
    const dz = this.playerZ - this.bigHeadZ;
    const dist = Math.hypot(dx, dz);

    // Keep him trailing menacingly while running continuously; close in fast when stopping/walking slow
    const minTrailingDist = this.isRunning ? 2.15 : 0.72 + (1 - this.bigHeadStopTimer / BIG_HEAD_STOP_KILL_SECONDS) * 1.4;
    if (dist > minTrailingDist) {
      const chaseSpeed = this.isRunning ? PLAYER_RUN_SPEED * 0.94 : 3.2;
      const step = Math.min(dist - minTrailingDist, chaseSpeed * dt);
      let nextX = this.bigHeadX + (dx / dist) * step;
      let nextZ = this.bigHeadZ + (dz / dist) * step;

      // Keep inside Room 2 / corridor doorway width so he never clips walls awkwardly
      if (nextZ < ROOM2_START_Z - 0.15) {
        nextX = THREE.MathUtils.clamp(nextX, -ROOM2_HALF_W + 0.65, ROOM2_HALF_W - 0.65);
      } else if (nextZ < DOOR_Z - 0.15) {
        nextX = THREE.MathUtils.clamp(nextX, -CORRIDOR_WIDTH / 2 + 0.55, CORRIDOR_WIDTH / 2 - 0.55);
      } else {
        nextX = THREE.MathUtils.clamp(nextX, -HALF_W + 0.65, HALF_W - 0.65);
      }
      this.bigHeadX = nextX;
      this.bigHeadZ = THREE.MathUtils.clamp(nextZ, ROOM2_END_Z + 0.6, HALF_D - 0.6);

      this.bigHeadStepAccum += step;
      if (this.bigHeadStepAccum >= 0.85) {
        this.bigHeadStepAccum = 0;
        const stompVol = THREE.MathUtils.clamp(1 - dist / 10, 0.3, 1.0);
        this.audio.playBigHeadStomp(stompVol);
        if (dist < 4.5) {
          this.screenShake = Math.max(this.screenShake, 0.14);
        }
      }
    }
  }

  private updateBigHeadVisuals(dt: number): void {
    this.objects.bigHeadGroup.position.set(this.bigHeadX, 0, this.bigHeadZ);
    const faceAngle = Math.atan2(this.playerX - this.bigHeadX, this.playerZ - this.bigHeadZ);
    this.objects.bigHeadGroup.rotation.y = faceAngle;

    if (!this.bigHeadActive) {
      // Eerie heavy idle breathing bob in Second Room before awakening
      this.objects.bigHeadHead.rotation.z = Math.sin(this.elapsedTime * 1.4) * 0.08;
      return;
    }

    // Heavy stomping chase animation
    const stride = Math.sin(this.elapsedTime * 10.5) * 0.42;
    this.objects.bigHeadLeftLeg.rotation.x = stride;
    this.objects.bigHeadRightLeg.rotation.x = -stride;
    this.objects.bigHeadLeftArm.rotation.x = -stride * 0.9 - 0.5;
    this.objects.bigHeadRightArm.rotation.x = stride * 0.9 - 0.5;
    this.objects.bigHeadHead.rotation.z = Math.sin(this.elapsedTime * 5.2) * 0.14;
    this.objects.bigHeadHead.rotation.x = 0.08;
    void dt;
  }

  private phantomTakeOneStep(stepSize: number, safeBuffer: number): void {
    const dx = this.playerX - this.phantomX;
    const dz = this.playerZ - this.phantomZ;
    const dist = Math.hypot(dx, dz);
    const minAllowedDist = PHANTOM_CATCH_DISTANCE + safeBuffer;
    if (dist <= minAllowedDist || dist < 0.001) {
      return;
    }
    const move = Math.min(stepSize, dist - minAllowedDist);
    const nx = this.phantomX + (dx / dist) * move;
    const nz = this.phantomZ + (dz / dist) * move;

    if (this.inFinalRoom) {
      this.phantomX = THREE.MathUtils.clamp(nx, -ROOM3_HALF_W + 0.55, ROOM3_HALF_W - 0.55);
      this.phantomZ = THREE.MathUtils.clamp(nz, ROOM3_END_Z + 0.55, ROOM3_START_Z - 0.55);
    } else if (this.phantomZone === 'room') {
      this.phantomX = THREE.MathUtils.clamp(nx, -HALF_W + 0.45, HALF_W - 0.45);
      this.phantomZ = THREE.MathUtils.clamp(nz, -HALF_D + 0.35, HALF_D - 0.45);
    } else {
      this.phantomX = THREE.MathUtils.clamp(nx, -CORRIDOR_WIDTH / 2 + 0.45, CORRIDOR_WIDTH / 2 - 0.45);
      this.phantomZ = THREE.MathUtils.clamp(nz, ROOM2_START_Z + 0.5, DOOR_Z - 0.25);
    }

    this.objects.phantomEyeLight.intensity = 2.6;
    this.audio.playPhantomStep(THREE.MathUtils.clamp(1 - dist / 9, 0.45, 1.0));
  }

  private updateHorrorEvents(dt: number): void {
    if (this.sisterFree) return;

    // 1. Randomly stop ALL sound for 3 full seconds, then one slow breath right next to player's ear
    if (this.silenceTimer > 0) {
      this.silenceTimer -= dt;
      if (this.silenceTimer <= 0) {
        this.silenceTimer = 0;
        this.audio.setTotalSilence(false);
        this.audio.playCloseEarBreath();
        this.screenShake = Math.max(this.screenShake, 0.1);
        this.nextSilenceCooldown = 28 + Math.random() * 20;
      }
    } else {
      this.nextSilenceCooldown -= dt;
      if (this.nextSilenceCooldown <= 0) {
        this.silenceTimer = 3.0;
        this.audio.setTotalSilence(true);
      }
    }

    // 2. Rare once-per-minute phantom step even when torch is ON (safe distance buffer so never kills)
    this.rareStepCooldown -= dt;
    if (
      this.rareStepCooldown <= 0 &&
      this.phantomFrozen &&
      this.torchOn &&
      this.battery > 0 &&
      this.silenceTimer <= 0
    ) {
      this.rareStepCooldown = 60 + Math.random() * 12;
      this.phantomTakeOneStep(0.58, 0.65);
      this.audio.playRareStep();
      this.screenShake = Math.max(this.screenShake, 0.18);
    }

    // 3. Distant sister whisper "Bhaiya..." echoing from the empty far corridor
    if (!this.inFinalRoom) {
      if (this.farWhisperTimer > 0) {
        this.farWhisperTimer -= dt;
        if (this.farWhisperTimer <= 0 && this.dialogueText === 'Bhaiya...') {
          this.dialogueText = null;
          this.dialogueSpeaker = null;
          this.emitHud();
        }
      } else if (this.silenceTimer <= 0 && !this.dialogueText) {
        this.farWhisperCooldown -= dt;
        if (this.farWhisperCooldown <= 0) {
          this.dialogueSpeaker = 'sister';
          this.dialogueText = 'Bhaiya...';
          this.farWhisperTimer = 3.4;
          this.farWhisperCooldown = 32 + Math.random() * 16;
          this.audio.playSisterWhisper();
          this.emitHud();
        }
      }
    }
  }

  private triggerGameOver(): void {
    this.audio.setTotalSilence(false);
    this.phase = 'gameover';
    this.screenShake = 1.0;
    this.audio.playGameOverScare();

    const rounded = Math.floor(this.survivedSeconds);
    if (rounded > this.bestSeconds) {
      this.bestSeconds = rounded;
      saveBestTime(rounded);
    }

    // Bring attacking creature right in front of player face for the red-screen scare
    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    if (this.killedByBigHead) {
      this.bigHeadX = this.playerX - dirX * 1.05;
      this.bigHeadZ = this.playerZ - dirZ * 1.05;
      this.updateBigHeadVisuals(0);
    } else {
      this.phantomX = this.playerX - dirX * 0.85;
      this.phantomZ = this.playerZ - dirZ * 0.85;
      this.updatePhantomVisuals(0);
    }
    this.emitHud();
  }

  private emitHud(): void {
    const distPhantom = Math.hypot(this.playerX - this.phantomX, this.playerZ - this.phantomZ);
    const distBH = this.bigHeadActive
      ? Math.hypot(this.playerX - this.bigHeadX, this.playerZ - this.bigHeadZ)
      : 99;
    const minDist = Math.min(distPhantom, distBH);
    const dangerLevel =
      this.phase === 'playing' ? THREE.MathUtils.clamp(1 - (minDist - 1.0) / 8.5, 0, 1) : 0;
    const breachWarning =
      this.phase === 'playing' && this.phantomZone === 'doorway'
        ? THREE.MathUtils.clamp(this.breachTimer / PHANTOM_BREACH_HOLD_SECONDS, 0.25, 1)
        : 0;
    const fusesCollectedCount = (this.fuse1Collected ? 1 : 0) + (this.fuse2Collected ? 1 : 0);

    this.onHudUpdate({
      phase: this.phase,
      battery: this.battery,
      torchOn: this.torchOn,
      phantomFrozen: this.phantomFrozen,
      phantomVisible: this.phantomVisible,
      phantomZone: this.phantomZone,
      phantomDistance: distPhantom,
      survivedSeconds: this.survivedSeconds,
      bestSeconds: this.bestSeconds,
      muted: this.audio.isMuted(),
      breachWarning,
      dangerLevel,
      contextLost: this.contextLost,
      objective: this.objective,
      hasFuse: this.getCarriedFuses() > 0,
      doorUnlocked: this.doorUnlocked,
      greenLightActive: this.greenLightTimer > 0,
      nearFuseBox: this.nearFuseBox,
      pickupNotice: this.pickupNotice,
      lookingAtBook: this.lookingAtBook,
      stamina: this.stamina,
      isRunning: this.isRunning,
      bigHeadActive: this.bigHeadActive,
      bigHeadStopTimer: this.bigHeadStopTimer,
      fusesCollectedCount,
      fusesInstalledCount: this.fusesInstalledCount,
      inFinalRoom: this.inFinalRoom,
      finalFusesCollected: this.getFinalFusesCollectedCount(),
      finalFusesInstalled: this.finalFusesInstalled,
      nearCageBox: this.nearCageBox,
      sisterFree: this.sisterFree,
      dialogueText: this.dialogueText,
      dialogueSpeaker: this.dialogueSpeaker,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.audio.dispose();
    this.objects.dispose();
    this.textures.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
