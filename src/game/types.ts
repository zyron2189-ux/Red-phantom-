export type GamePhase = 'title' | 'playing' | 'gameover' | 'escaped' | 'ending';

export type PhantomZone = 'corridor' | 'doorway' | 'room';

export type ObjectiveState = 'find_fuse' | 'put_fuse' | 'escape' | 'enter_room333' | 'final_fuses';

export type DialogueSpeaker = 'phantom' | 'sister' | null;

export interface HudSnapshot {
  phase: GamePhase;
  battery: number; // 0..100
  torchOn: boolean;
  phantomFrozen: boolean;
  phantomVisible: boolean;
  phantomZone: PhantomZone;
  phantomDistance: number;
  survivedSeconds: number;
  bestSeconds: number;
  muted: boolean;
  breachWarning: number; // 0..1 intensity when phantom bangs on door
  dangerLevel: number; // 0..1 proximity terror factor
  contextLost: boolean;
  objective: ObjectiveState;
  hasFuse: boolean;
  doorUnlocked: boolean;
  greenLightActive: boolean;
  nearFuseBox: boolean;
  pickupNotice: string | null;
  lookingAtBook: boolean;
  stamina: number; // 0..100
  isRunning: boolean;
  bigHeadActive: boolean;
  bigHeadStopTimer: number; // 0..3.0 seconds
  fusesCollectedCount: number; // 0..2
  fusesInstalledCount: number; // 0..2
  inFinalRoom: boolean;
  finalFusesCollected: number; // 0..3
  finalFusesInstalled: number; // 0..3
  nearCageBox: boolean;
  sisterFree: boolean;
  dialogueText: string | null;
  dialogueSpeaker: DialogueSpeaker;
}

// Room is strictly 8 x 6 blocks (1 block = 1 world unit)
export const ROOM_WIDTH = 8; // X: -4 .. +4
export const ROOM_DEPTH = 6; // Z: -3 .. +3
export const ROOM_HEIGHT = 3.6; // Y: 0 .. 3.6
export const HALF_W = ROOM_WIDTH / 2;
export const HALF_D = ROOM_DEPTH / 2;

export const DOOR_WIDTH = 1.84;
export const DOOR_HEIGHT = 2.55;
export const DOOR_Z = -HALF_D; // -3.0

// Dark corridor extending outside Cell 333 (walkable)
export const CORRIDOR_WIDTH = 3.4; // X: -1.7 .. +1.7
export const CORRIDOR_HEIGHT = 3.2;
export const CORRIDOR_LENGTH = 11.8; // extends z = -3 .. -14.8
export const CORRIDOR_END_Z = DOOR_Z - CORRIDOR_LENGTH; // -14.8

// Second room beyond corridor end (8.4 x 10 blocks)
export const ROOM2_WIDTH = 8.4; // X: -4.2 .. +4.2
export const ROOM2_DEPTH = 10.0; // Z: -14.8 .. -24.8
export const ROOM2_HEIGHT = 3.8;
export const ROOM2_HALF_W = ROOM2_WIDTH / 2;
export const ROOM2_START_Z = CORRIDOR_END_Z; // -14.8
export const ROOM2_END_Z = ROOM2_START_Z - ROOM2_DEPTH; // -24.8

// Final Room 333 (big boss room beyond Second Room: 14 x 14 blocks)
export const ROOM3_WIDTH = 14.0; // X: -7 .. +7
export const ROOM3_DEPTH = 14.0; // Z: -24.8 .. -38.8
export const ROOM3_HEIGHT = 4.6;
export const ROOM3_HALF_W = ROOM3_WIDTH / 2;
export const ROOM3_START_Z = ROOM2_END_Z; // -24.8
export const ROOM3_END_Z = ROOM3_START_Z - ROOM3_DEPTH; // -38.8
export const ROOM3_CENTER_Z = ROOM3_START_Z - ROOM3_DEPTH / 2; // -31.8

export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_RADIUS = 0.42;
export const PLAYER_SPEED = 2.85;
export const PLAYER_RUN_SPEED = 4.75;

// Torch battery lasts exactly 60 seconds while turned on
export const BATTERY_DURATION_SECONDS = 60;

// Stamina drains while running, refills slowly when not running
export const STAMINA_DRAIN_PER_SEC = 100 / 11; // ~11s continuous sprint
export const STAMINA_REFILL_PER_SEC = 100 / 9; // ~9s slow full refill

// Bed footprint (left wall, grounded at y = 0)
export const BED_BOUNDS = {
  minX: -3.92,
  maxX: -2.42,
  minZ: -1.15,
  maxZ: 1.35,
};

// Interactive book on the bed
export const BOOK_POS = { x: -2.92, y: 0.8, z: 0.42 };
export const BOOK_LOOK_DISTANCE = 3.4;

// Interactive objective props
export const BATTERY_PICKUP_POS = { x: -0.92, z: -7.1 };
export const FUSE_PICKUP_POS = { x: 1.05, z: -13.2 };
export const FUSE2_PICKUP_POS = { x: 0.0, z: -23.1 };
export const FUSE_BOX_POS = { x: 1.62, y: 1.38, z: -2.88 };
export const PICKUP_TOUCH_RADIUS = 1.1;
export const FUSE_BOX_INTERACT_RADIUS = 2.35;
export const FUSE_BOX_AUTO_RADIUS = 1.4;
export const GREEN_LIGHT_DURATION_SECONDS = 2.0;

// Final Room 333 props (cage in corner, 3 fuses, cage fuse box, spare battery)
export const CAGE_POS = { x: 4.9, z: -36.5 };
export const CAGE_HALF_SIZE = 1.15;
export const CAGE_BOX_POS = { x: 3.1, y: 1.38, z: -35.6 };
export const FINAL_FUSE_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -5.4, z: -28.6 },
  { x: -5.3, z: -36.4 },
  { x: 5.4, z: -29.2 },
];
export const FINAL_BATTERY_POS = { x: -1.45, z: -27.2 };
export const CAGE_BOX_INTERACT_RADIUS = 2.6;
export const CAGE_BOX_AUTO_RADIUS = 1.55;

// Big-head creature constants
export const BIG_HEAD_START_POS = { x: 0.0, z: -20.2 };
export const BIG_HEAD_STOP_KILL_SECONDS = 3.0;

// Phantom positions & rules (UNCHANGED rule outside Room 333: moves only when torch OFF or not looked at;
// inside Final Room 333: moves ONLY when torch is OFF)
export const PHANTOM_START_Z = -11.4;
export const PHANTOM_DOOR_STOP_Z = -3.65;
export const PHANTOM_BREACH_Z = -2.2;
export const PHANTOM_CATCH_DISTANCE = 0.86;
export const PHANTOM_CORRIDOR_SPEED = 0.85;
export const PHANTOM_ROOM_SPEED = 1.48;
export const FINAL_PHANTOM_SPEED = 2.05;
export const PHANTOM_BREACH_HOLD_SECONDS = 1.65;
export const PHANTOM_FREEZE_ANGLE_DEG = 26; // generous cone for mobile touch aim

export const BEST_TIME_STORAGE_KEY = 'red_phantom_cell_333_best_s';
