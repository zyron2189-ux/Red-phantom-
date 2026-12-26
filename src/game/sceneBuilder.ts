import * as THREE from 'three';
import {
  BATTERY_PICKUP_POS,
  BIG_HEAD_START_POS,
  BOOK_POS,
  CAGE_BOX_POS,
  CAGE_HALF_SIZE,
  CAGE_POS,
  CORRIDOR_END_Z,
  CORRIDOR_HEIGHT,
  CORRIDOR_LENGTH,
  CORRIDOR_WIDTH,
  DOOR_HEIGHT,
  DOOR_WIDTH,
  DOOR_Z,
  FINAL_BATTERY_POS,
  FINAL_FUSE_POSITIONS,
  FUSE2_PICKUP_POS,
  FUSE_BOX_POS,
  FUSE_PICKUP_POS,
  HALF_D,
  HALF_W,
  ROOM2_DEPTH,
  ROOM2_END_Z,
  ROOM2_HALF_W,
  ROOM2_HEIGHT,
  ROOM2_START_Z,
  ROOM2_WIDTH,
  ROOM3_CENTER_Z,
  ROOM3_DEPTH,
  ROOM3_END_Z,
  ROOM3_HALF_W,
  ROOM3_HEIGHT,
  ROOM3_START_Z,
  ROOM3_WIDTH,
  ROOM_DEPTH,
  ROOM_HEIGHT,
  ROOM_WIDTH,
} from './types';
import { ProceduralTextureSet } from './textures';

export interface CellSceneObjects {
  root: THREE.Group;
  doorPivot: THREE.Group;
  padlockMesh: THREE.Mesh;
  ceilingBulbMat: THREE.MeshStandardMaterial;
  ceilingRedLight: THREE.PointLight;
  phantomGroup: THREE.Group;
  phantomHead: THREE.Group;
  phantomLeftLeg: THREE.Group;
  phantomRightLeg: THREE.Group;
  phantomLeftArm: THREE.Group;
  phantomRightArm: THREE.Group;
  phantomEyeLight: THREE.PointLight;
  phantomTargetPoint: THREE.Object3D;
  phantomHitBox: THREE.Mesh;
  corridorAmbientLight: THREE.PointLight;
  batteryPickupGroup: THREE.Group;
  fusePickupGroup: THREE.Group;
  fuse2PickupGroup: THREE.Group;
  fuseBoxInstalledMesh: THREE.Mesh;
  fuseBoxInstalledMesh2: THREE.Mesh;
  fuseBoxLedMat: THREE.MeshStandardMaterial;
  exitGlowLight: THREE.PointLight;
  bookTargetPoint: THREE.Object3D;
  bigHeadGroup: THREE.Group;
  bigHeadHead: THREE.Group;
  bigHeadLeftLeg: THREE.Group;
  bigHeadRightLeg: THREE.Group;
  bigHeadLeftArm: THREE.Group;
  bigHeadRightArm: THREE.Group;
  finalGateMesh: THREE.Group;
  room3CenterLight: THREE.PointLight;
  room3BulbMat: THREE.MeshStandardMaterial;
  finalBatteryGroup: THREE.Group;
  finalFuseGroups: THREE.Group[];
  cageDoorPivot: THREE.Group;
  cagePadlockMesh: THREE.Mesh;
  cageLight: THREE.PointLight;
  cageBulbMat: THREE.MeshStandardMaterial;
  cageBoxLedMat: THREE.MeshStandardMaterial;
  cageFuseMeshes: THREE.Mesh[];
  sisterGroup: THREE.Group;
  sisterHead: THREE.Group;
  sisterLeftArm: THREE.Group;
  sisterRightArm: THREE.Group;
  dispose: () => void;
}

function makeRepeatedMaterial(
  baseMap: THREE.CanvasTexture,
  roughMap: THREE.CanvasTexture | null,
  repeatX: number,
  repeatY: number,
  roughness: number,
  metalness: number,
  color = 0xffffff,
): THREE.MeshStandardMaterial {
  const map = baseMap.clone();
  map.repeat.set(repeatX, repeatY);
  map.needsUpdate = true;

  let roughnessMap: THREE.CanvasTexture | undefined;
  if (roughMap) {
    roughnessMap = roughMap.clone();
    roughnessMap.repeat.set(repeatX, repeatY);
    roughnessMap.needsUpdate = true;
  }

  return new THREE.MeshStandardMaterial({
    color,
    map,
    roughnessMap,
    roughness,
    metalness,
  });
}

function createEyeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 36, 36, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 16, 16, 0.45)');
  grad.addColorStop(1, 'rgba(180, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildCellScene(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): CellSceneObjects {
  const root = new THREE.Group();
  const extraTextures: THREE.Texture[] = [];

  // Shared iron / dark steel materials (contrasted roughness & metalness)
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x3b3f44,
    roughness: 0.42,
    metalness: 0.82,
  });
  const rustedIronMat = new THREE.MeshStandardMaterial({
    color: 0x453530,
    roughness: 0.72,
    metalness: 0.56,
  });
  const doorPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ironDoorMap,
    roughnessMap: textures.ironDoorRoughnessMap,
    roughness: 0.68,
    metalness: 0.72,
  });

  // ── 1. ROOM SHELL: Strictly 8 x 6 blocks ─────────────────────────────────
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorMap,
    roughnessMap: textures.floorRoughnessMap,
    roughness: 0.88,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = !isSoftwareGl;
  root.add(floor);

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ceilingMap,
    roughness: 0.96,
    metalness: 0.02,
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM_HEIGHT;
  root.add(ceiling);

  // Back wall (z = +3)
  const backWallMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 4, 2, 0.94, 0.04);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_HEIGHT), backWallMat);
  backWall.position.set(0, ROOM_HEIGHT / 2, HALF_D);
  backWall.rotation.y = Math.PI;
  backWall.receiveShadow = !isSoftwareGl;
  root.add(backWall);

  // Left wall (x = -4)
  const sideWallMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 3, 2, 0.94, 0.04);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_DEPTH, ROOM_HEIGHT), sideWallMat);
  leftWall.position.set(-HALF_W, ROOM_HEIGHT / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = !isSoftwareGl;
  root.add(leftWall);

  // Right wall (x = +4)
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_DEPTH, ROOM_HEIGHT), sideWallMat);
  rightWall.position.set(HALF_W, ROOM_HEIGHT / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.receiveShadow = !isSoftwareGl;
  root.add(rightWall);

  // Front wall (z = -3) split around the locked door opening
  const sideSegmentW = (ROOM_WIDTH - DOOR_WIDTH) / 2; // 3.2
  const frontSideMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 1.6, 2, 0.94, 0.04);
  const frontTopH = ROOM_HEIGHT - DOOR_HEIGHT; // 1.05
  const frontTopMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 0.8, 0.6, 0.94, 0.04);

  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(sideSegmentW, ROOM_HEIGHT, 0.24), frontSideMat);
  frontLeft.position.set(-(DOOR_WIDTH / 2 + sideSegmentW / 2), ROOM_HEIGHT / 2, DOOR_Z - 0.12);
  frontLeft.receiveShadow = !isSoftwareGl;
  root.add(frontLeft);

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(sideSegmentW, ROOM_HEIGHT, 0.24), frontSideMat);
  frontRight.position.set(DOOR_WIDTH / 2 + sideSegmentW / 2, ROOM_HEIGHT / 2, DOOR_Z - 0.12);
  frontRight.receiveShadow = !isSoftwareGl;
  root.add(frontRight);

  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH, frontTopH, 0.24), frontTopMat);
  frontTop.position.set(0, DOOR_HEIGHT + frontTopH / 2, DOOR_Z - 0.12);
  frontTop.receiveShadow = !isSoftwareGl;
  root.add(frontTop);

  // Dark concrete baseboards along walls to ground the cell architecture
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x181615, roughness: 0.9, metalness: 0.08 });
  const trimH = 0.16;
  const trimD = 0.06;
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(ROOM_WIDTH, trimH, trimD), trimMat);
  backTrim.position.set(0, trimH / 2, HALF_D - trimD / 2);
  root.add(backTrim);
  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(trimD, trimH, ROOM_DEPTH), trimMat);
  leftTrim.position.set(-HALF_W + trimD / 2, trimH / 2, 0);
  root.add(leftTrim);
  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(trimD, trimH, ROOM_DEPTH), trimMat);
  rightTrim.position.set(HALF_W - trimD / 2, trimH / 2, 0);
  root.add(rightTrim);
  const frontLeftTrim = new THREE.Mesh(new THREE.BoxGeometry(sideSegmentW, trimH, trimD), trimMat);
  frontLeftTrim.position.set(-(DOOR_WIDTH / 2 + sideSegmentW / 2), trimH / 2, DOOR_Z + trimD / 2);
  root.add(frontLeftTrim);
  const frontRightTrim = new THREE.Mesh(new THREE.BoxGeometry(sideSegmentW, trimH, trimD), trimMat);
  frontRightTrim.position.set(DOOR_WIDTH / 2 + sideSegmentW / 2, trimH / 2, DOOR_Z + trimD / 2);
  root.add(frontRightTrim);

  // Concrete corner columns for blocky structural weight
  const colMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.92, metalness: 0.05 });
  const colGeo = new THREE.BoxGeometry(0.28, ROOM_HEIGHT, 0.28);
  for (const [cx, cz] of [
    [-HALF_W + 0.12, -HALF_D + 0.12],
    [HALF_W - 0.12, -HALF_D + 0.12],
    [-HALF_W + 0.12, HALF_D - 0.12],
    [HALF_W - 0.12, HALF_D - 0.12],
  ]) {
    const col = new THREE.Mesh(colGeo, colMat);
    col.position.set(cx, ROOM_HEIGHT / 2, cz);
    root.add(col);
  }

  // ── 2. DARK CORRIDOR (visual backdrop outside door only) ─────────────────
  const corridorWallMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 5.2, 1.8, 0.96, 0.02, 0x7d7674);
  const corridorFloorMat = makeRepeatedMaterial(textures.floorMap, textures.floorRoughnessMap, 1.5, 5.2, 0.9, 0.06, 0x706a68);
  const corridorMidZ = DOOR_Z - 0.24 - CORRIDOR_LENGTH / 2;

  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_WIDTH, CORRIDOR_LENGTH), corridorFloorMat);
  corrFloor.rotation.x = -Math.PI / 2;
  corrFloor.position.set(0, 0.002, corridorMidZ);
  root.add(corrFloor);

  const corrCeil = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_WIDTH, CORRIDOR_LENGTH), ceilingMat);
  corrCeil.rotation.x = Math.PI / 2;
  corrCeil.position.set(0, CORRIDOR_HEIGHT, corridorMidZ);
  root.add(corrCeil);

  const corrLeft = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_LENGTH, CORRIDOR_HEIGHT), corridorWallMat);
  corrLeft.position.set(-CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, corridorMidZ);
  corrLeft.rotation.y = Math.PI / 2;
  root.add(corrLeft);

  const corrRight = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_LENGTH, CORRIDOR_HEIGHT), corridorWallMat);
  corrRight.position.set(CORRIDOR_WIDTH / 2, CORRIDOR_HEIGHT / 2, corridorMidZ);
  corrRight.rotation.y = -Math.PI / 2;
  root.add(corrRight);

  // Structural corridor concrete ceiling beams for depth perception while walking
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.94, metalness: 0.05 });
  for (const bz of [-5.5, -8.5, -11.5]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(CORRIDOR_WIDTH, 0.22, 0.24), beamMat);
    beam.position.set(0, CORRIDOR_HEIGHT - 0.11, bz);
    root.add(beam);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, CORRIDOR_HEIGHT, 0.22), beamMat);
    postL.position.set(-CORRIDOR_WIDTH / 2 + 0.09, CORRIDOR_HEIGHT / 2, bz);
    root.add(postL);

    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.18, CORRIDOR_HEIGHT, 0.22), beamMat);
    postR.position.set(CORRIDOR_WIDTH / 2 - 0.09, CORRIDOR_HEIGHT / 2, bz);
    root.add(postR);
  }

  // Dark storage crate tucked along right corridor wall before Second Room holding 1st fuse
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x3a2e25, roughness: 0.92, metalness: 0.1 });
  const endCrate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.68), crateMat);
  endCrate.position.set(FUSE_PICKUP_POS.x + 0.18, 0.22, FUSE_PICKUP_POS.z);
  endCrate.castShadow = !isSoftwareGl;
  root.add(endCrate);

  const cornerPipe = new THREE.Mesh(new THREE.BoxGeometry(0.12, CORRIDOR_HEIGHT, 0.12), rustedIronMat);
  cornerPipe.position.set(-CORRIDOR_WIDTH / 2 + 0.12, CORRIDOR_HEIGHT / 2, CORRIDOR_END_Z + 0.18);
  root.add(cornerPipe);

  // ── 2A. SECOND ROOM (beyond corridor end, z: -14.8 .. -24.8) ──────────────
  const room2MidZ = ROOM2_START_Z - ROOM2_DEPTH / 2;
  const r2FloorMat = makeRepeatedMaterial(textures.floorMap, textures.floorRoughnessMap, 4.2, 5, 0.9, 0.06, 0x857c7a);
  const r2Floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2_WIDTH, ROOM2_DEPTH), r2FloorMat);
  r2Floor.rotation.x = -Math.PI / 2;
  r2Floor.position.set(0, 0.004, room2MidZ);
  r2Floor.receiveShadow = !isSoftwareGl;
  root.add(r2Floor);

  const r2Ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2_WIDTH, ROOM2_DEPTH), ceilingMat);
  r2Ceil.rotation.x = Math.PI / 2;
  r2Ceil.position.set(0, ROOM2_HEIGHT, room2MidZ);
  root.add(r2Ceil);

  const r2WallMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 4.2, 2, 0.95, 0.04, 0x8a7e7b);
  const r2SideMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 5, 2, 0.95, 0.04, 0x827775);

  // Room 2 back wall split around the open iron archway into Final Room 333
  const r3ArchW = 3.4;
  const r3ArchH = 3.2;
  const r2BackSegW = (ROOM2_WIDTH - r3ArchW) / 2;
  const r2BackSegMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 1.3, 2, 0.95, 0.04, 0x8a7e7b);
  const r2BackL = new THREE.Mesh(new THREE.PlaneGeometry(r2BackSegW, ROOM2_HEIGHT), r2BackSegMat);
  r2BackL.position.set(-(r3ArchW / 2 + r2BackSegW / 2), ROOM2_HEIGHT / 2, ROOM2_END_Z);
  root.add(r2BackL);
  const r2BackR = new THREE.Mesh(new THREE.PlaneGeometry(r2BackSegW, ROOM2_HEIGHT), r2BackSegMat);
  r2BackR.position.set(r3ArchW / 2 + r2BackSegW / 2, ROOM2_HEIGHT / 2, ROOM2_END_Z);
  root.add(r2BackR);
  const r2BackTopH = ROOM2_HEIGHT - r3ArchH;
  const r2BackTop = new THREE.Mesh(new THREE.PlaneGeometry(r3ArchW, r2BackTopH), r2BackSegMat);
  r2BackTop.position.set(0, r3ArchH + r2BackTopH / 2, ROOM2_END_Z);
  root.add(r2BackTop);

  // Heavy archway frame & glowing ROOM 333 plaque facing Room 2
  const r3JambL = new THREE.Mesh(new THREE.BoxGeometry(0.24, r3ArchH + 0.2, 0.34), darkIronMat);
  r3JambL.position.set(-r3ArchW / 2 - 0.1, (r3ArchH + 0.2) / 2, ROOM2_END_Z);
  root.add(r3JambL);
  const r3JambR = new THREE.Mesh(new THREE.BoxGeometry(0.24, r3ArchH + 0.2, 0.34), darkIronMat);
  r3JambR.position.set(r3ArchW / 2 + 0.1, (r3ArchH + 0.2) / 2, ROOM2_END_Z);
  root.add(r3JambR);
  const r3Lintel = new THREE.Mesh(new THREE.BoxGeometry(r3ArchW + 0.44, 0.26, 0.36), darkIronMat);
  r3Lintel.position.set(0, r3ArchH + 0.12, ROOM2_END_Z);
  root.add(r3Lintel);

  const r3SignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.room333SignMap,
    emissive: 0x6b0b0d,
    emissiveMap: textures.room333SignMap,
    emissiveIntensity: 0.72,
    roughness: 0.58,
    metalness: 0.3,
  });
  const r3Sign = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.42), r3SignMat);
  r3Sign.position.set(0, r3ArchH + 0.44, ROOM2_END_Z + 0.04);
  root.add(r3Sign);

  // Barred iron shutter gate that slams down behind player on entering Final Room 333
  const finalGateMesh = new THREE.Group();
  finalGateMesh.position.set(0, r3ArchH + 0.1, ROOM2_END_Z - 0.08);
  const gateTopRail = new THREE.Mesh(new THREE.BoxGeometry(r3ArchW, 0.14, 0.12), darkIronMat);
  gateTopRail.position.set(0, r3ArchH - 0.08, 0);
  finalGateMesh.add(gateTopRail);
  const gateMidRail = new THREE.Mesh(new THREE.BoxGeometry(r3ArchW, 0.1, 0.1), rustedIronMat);
  gateMidRail.position.set(0, r3ArchH * 0.5, 0);
  finalGateMesh.add(gateMidRail);
  const gateBotRail = new THREE.Mesh(new THREE.BoxGeometry(r3ArchW, 0.14, 0.12), darkIronMat);
  gateBotRail.position.set(0, 0.08, 0);
  finalGateMesh.add(gateBotRail);
  for (let i = -3; i <= 3; i++) {
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, r3ArchH, 0.06), darkIronMat);
    gBar.position.set(i * 0.46, r3ArchH / 2, 0);
    finalGateMesh.add(gBar);
  }
  root.add(finalGateMesh);

  const r2LeftWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2_DEPTH, ROOM2_HEIGHT), r2SideMat);
  r2LeftWall.position.set(-ROOM2_HALF_W, ROOM2_HEIGHT / 2, room2MidZ);
  r2LeftWall.rotation.y = Math.PI / 2;
  root.add(r2LeftWall);

  const r2RightWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM2_DEPTH, ROOM2_HEIGHT), r2SideMat);
  r2RightWall.position.set(ROOM2_HALF_W, ROOM2_HEIGHT / 2, room2MidZ);
  r2RightWall.rotation.y = -Math.PI / 2;
  root.add(r2RightWall);

  // Front wall segments framing the open archway from the corridor into the Second Room
  const r2SideSegW = (ROOM2_WIDTH - CORRIDOR_WIDTH) / 2;
  const r2FrontSegMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 1.3, 2, 0.95, 0.04, 0x807674);
  const r2FrontL = new THREE.Mesh(new THREE.PlaneGeometry(r2SideSegW, ROOM2_HEIGHT), r2FrontSegMat);
  r2FrontL.position.set(-(CORRIDOR_WIDTH / 2 + r2SideSegW / 2), ROOM2_HEIGHT / 2, ROOM2_START_Z);
  r2FrontL.rotation.y = Math.PI;
  root.add(r2FrontL);
  const r2FrontR = new THREE.Mesh(new THREE.PlaneGeometry(r2SideSegW, ROOM2_HEIGHT), r2FrontSegMat);
  r2FrontR.position.set(CORRIDOR_WIDTH / 2 + r2SideSegW / 2, ROOM2_HEIGHT / 2, ROOM2_START_Z);
  r2FrontR.rotation.y = Math.PI;
  root.add(r2FrontR);
  const r2ArchTopH = ROOM2_HEIGHT - CORRIDOR_HEIGHT;
  const r2FrontTop = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_WIDTH, r2ArchTopH), r2FrontSegMat);
  r2FrontTop.position.set(0, CORRIDOR_HEIGHT + r2ArchTopH / 2, ROOM2_START_Z);
  r2FrontTop.rotation.y = Math.PI;
  root.add(r2FrontTop);

  // Heavy iron archway beam framing the entrance to the Second Room
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(CORRIDOR_WIDTH + 0.36, 0.24, 0.28), darkIronMat);
  archBeam.position.set(0, CORRIDOR_HEIGHT, ROOM2_START_Z);
  root.add(archBeam);

  // Dim ominous red light illuminating the Second Room so the Big-Head Creature reads immediately
  const room2Light = new THREE.PointLight(0xcc1a1e, 2.4, 14, 1.5);
  room2Light.position.set(0, 3.2, -20.5);
  root.add(room2Light);

  // Concrete pedestal at back of Second Room behind Big-Head Creature holding 2nd Fuse
  const fuse2Pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.76), crateMat);
  fuse2Pedestal.position.set(FUSE2_PICKUP_POS.x, 0.26, FUSE2_PICKUP_POS.z);
  fuse2Pedestal.castShadow = !isSoftwareGl;
  root.add(fuse2Pedestal);

  // ── 2B. BATTERY PICKUP (in corridor, refills torch battery to full) ──────
  const batteryPickupGroup = new THREE.Group();
  batteryPickupGroup.position.set(BATTERY_PICKUP_POS.x, 0.28, BATTERY_PICKUP_POS.z);

  const batBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c2126,
    roughness: 0.45,
    metalness: 0.42,
  });
  const batBandMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    emissive: 0xcbd5e1,
    emissiveIntensity: 0.65,
    roughness: 0.35,
    metalness: 0.25,
  });
  const batCapMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.5,
    roughness: 0.32,
    metalness: 0.78,
  });

  const batBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), batBodyMat);
  batteryPickupGroup.add(batBody);
  const batBand = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.25), batBandMat);
  batBand.position.y = 0.04;
  batteryPickupGroup.add(batBand);
  const batCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), batCapMat);
  batCap.position.y = 0.21;
  batteryPickupGroup.add(batCap);

  const batGlow = new THREE.PointLight(0xdbeafe, 0.95, 2.8, 1.8);
  batGlow.position.y = 0.16;
  batteryPickupGroup.add(batGlow);
  root.add(batteryPickupGroup);

  // ── 2C. HIDDEN FUSE PICKUP (at corridor end) ─────────────────────────────
  const fusePickupGroup = new THREE.Group();
  fusePickupGroup.position.set(FUSE_PICKUP_POS.x, 0.6, FUSE_PICKUP_POS.z);

  const fuseGlassMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.24,
    metalness: 0.15,
  });
  const fuseCapMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.32,
    metalness: 0.85,
  });

  const fuseCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 8), fuseGlassMat);
  fuseCore.rotation.z = Math.PI / 2;
  fusePickupGroup.add(fuseCore);

  const fuseCapL = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 8), fuseCapMat);
  fuseCapL.rotation.z = Math.PI / 2;
  fuseCapL.position.x = -0.15;
  fusePickupGroup.add(fuseCapL);

  const fuseCapR = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 8), fuseCapMat);
  fuseCapR.rotation.z = Math.PI / 2;
  fuseCapR.position.x = 0.15;
  fusePickupGroup.add(fuseCapR);

  const fuseGlow = new THREE.PointLight(0xf59e0b, 1.05, 3.0, 1.8);
  fuseGlow.position.y = 0.15;
  fusePickupGroup.add(fuseGlow);
  root.add(fusePickupGroup);

  // ── 2D. SECOND FUSE PICKUP (behind Big-Head Creature in Second Room) ─────
  const fuse2PickupGroup = fusePickupGroup.clone(true);
  fuse2PickupGroup.position.set(FUSE2_PICKUP_POS.x, 0.72, FUSE2_PICKUP_POS.z);
  root.add(fuse2PickupGroup);

  // Subtle dark crimson corridor glow for depth perception
  const corridorAmbientLight = new THREE.PointLight(0x4d0d12, 1.45, 11, 1.65);
  corridorAmbientLight.position.set(0, 2.75, -9.2);
  root.add(corridorAmbientLight);

  // ── 3. LOCKED IRON DOOR (multi-part composite group, hinged) ─────────────
  const doorFrameGroup = new THREE.Group();
  doorFrameGroup.position.set(0, 0, DOOR_Z);

  const jambW = 0.14;
  const jambD = 0.36;
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, DOOR_HEIGHT + 0.08, jambD), darkIronMat);
  leftJamb.position.set(-DOOR_WIDTH / 2 - jambW / 2 + 0.04, (DOOR_HEIGHT + 0.08) / 2, -0.1);
  doorFrameGroup.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, DOOR_HEIGHT + 0.08, jambD), darkIronMat);
  rightJamb.position.set(DOOR_WIDTH / 2 + jambW / 2 - 0.04, (DOOR_HEIGHT + 0.08) / 2, -0.1);
  doorFrameGroup.add(rightJamb);

  const topJamb = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH + jambW * 2, jambW, jambD), darkIronMat);
  topJamb.position.set(0, DOOR_HEIGHT + 0.05, -0.1);
  doorFrameGroup.add(topJamb);

  // Steel door threshold plate
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH + 0.12, 0.04, 0.4), rustedIronMat);
  threshold.position.set(0, 0.02, -0.1);
  doorFrameGroup.add(threshold);

  // CELL 333 plaque mounted above door
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cellSignMap,
    emissive: 0x3b0809,
    emissiveMap: textures.cellSignMap,
    emissiveIntensity: 0.45,
    roughness: 0.65,
    metalness: 0.35,
  });
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 0.06), darkIronMat);
  signFrame.position.set(0, DOOR_HEIGHT + 0.46, 0.02);
  doorFrameGroup.add(signFrame);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.32), signMat);
  signFace.position.set(0, DOOR_HEIGHT + 0.46, 0.055);
  doorFrameGroup.add(signFace);

  // Door leaf pivoted on left hinge (x = -DOOR_WIDTH/2)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-DOOR_WIDTH / 2 + 0.04, 0, -0.02);
  const leafW = DOOR_WIDTH - 0.08; // 1.52
  const leafT = 0.09;

  // Lower solid iron panel (y: 0.04 .. 1.32)
  const lowerH = 1.28;
  const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(leafW, lowerH, leafT), doorPlateMat);
  lowerPanel.position.set(leafW / 2, lowerH / 2 + 0.04, 0);
  lowerPanel.castShadow = !isSoftwareGl;
  lowerPanel.receiveShadow = !isSoftwareGl;
  doorPivot.add(lowerPanel);

  // Upper side stiles framing the barred observation window
  const stileW = 0.22;
  const upperH = DOOR_HEIGHT - lowerH - 0.04; // ~1.23
  const upperMidY = lowerH + 0.04 + upperH / 2;

  const leftStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, upperH, leafT), doorPlateMat);
  leftStile.position.set(stileW / 2, upperMidY, 0);
  doorPivot.add(leftStile);

  const rightStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, upperH, leafT), doorPlateMat);
  rightStile.position.set(leafW - stileW / 2, upperMidY, 0);
  doorPivot.add(rightStile);

  // Top rail above window
  const topRailH = 0.18;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, topRailH, leafT), doorPlateMat);
  topRail.position.set(leafW / 2, DOOR_HEIGHT - topRailH / 2, 0);
  doorPivot.add(topRail);

  // Forged steel bars across the open viewport window (clear sightline to corridor)
  const winW = leafW - stileW * 2;
  const winH = upperH - topRailH;
  const winBottom = lowerH + 0.04;
  const barGeoV = new THREE.BoxGeometry(0.045, winH + 0.04, 0.045);
  const barCount = 4;
  for (let i = 0; i < barCount; i++) {
    const bx = stileW + ((i + 1) / (barCount + 1)) * winW;
    const bar = new THREE.Mesh(barGeoV, darkIronMat);
    bar.position.set(bx, winBottom + winH / 2, 0);
    bar.castShadow = !isSoftwareGl;
    doorPivot.add(bar);
  }
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.04, 0.045, 0.05), darkIronMat);
  crossBar.position.set(leafW / 2, winBottom + winH * 0.3, 0);
  doorPivot.add(crossBar);

  // Heavy lock latch, slide bolt, handle, and padlock on room side
  const boltTrack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.05), rustedIronMat);
  boltTrack.position.set(leafW - 0.2, 1.06, leafT / 2 + 0.02);
  doorPivot.add(boltTrack);

  const boltHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.06), darkIronMat);
  boltHandle.position.set(leafW - 0.34, 1.06, leafT / 2 + 0.05);
  doorPivot.add(boltHandle);

  const padlockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), rustedIronMat);
  padlockMesh.position.set(leafW - 0.08, 0.94, leafT / 2 + 0.06);
  doorPivot.add(padlockMesh);

  const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.03), darkIronMat);
  shackle.position.set(0, 0.1, 0);
  padlockMesh.add(shackle);

  doorFrameGroup.add(doorPivot);
  root.add(doorFrameGroup);

  // Soft green exit glow hovering in the doorway once unlocked
  const exitGlowLight = new THREE.PointLight(0x22c55e, 0, 7.5, 1.5);
  exitGlowLight.position.set(0, 2.25, DOOR_Z - 0.35);
  root.add(exitGlowLight);

  // ── 3B. FUSE BOX NEAR DOOR (inside Cell 333, right of iron door) ─────────
  const fuseBoxGroup = new THREE.Group();
  fuseBoxGroup.position.set(FUSE_BOX_POS.x, FUSE_BOX_POS.y, FUSE_BOX_POS.z);

  const boxCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.14), darkIronMat);
  boxCabinet.castShadow = !isSoftwareGl;
  fuseBoxGroup.add(boxCabinet);

  const boxRecess = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.32, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.9, metalness: 0.2 }),
  );
  boxRecess.position.set(0, -0.06, 0.062);
  fuseBoxGroup.add(boxRecess);

  const boxLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fuseBoxLabelMap,
      emissive: 0x3b2408,
      emissiveMap: textures.fuseBoxLabelMap,
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.3,
    }),
  );
  boxLabel.position.set(0, 0.2, 0.075);
  fuseBoxGroup.add(boxLabel);

  // Status LED on box (red = missing fuse, green = powered)
  const fuseBoxLedMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 2.0,
    roughness: 0.25,
    metalness: 0.1,
  });
  const boxLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), fuseBoxLedMat);
  boxLed.position.set(0, -0.26, 0.078);
  fuseBoxGroup.add(boxLed);

  // Metal conduit pipe connecting fuse box up to the ceiling light power line
  const conduitPipe = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, ROOM_HEIGHT - FUSE_BOX_POS.y - 0.3, 0.05),
    rustedIronMat,
  );
  conduitPipe.position.set(0, (ROOM_HEIGHT - FUSE_BOX_POS.y) / 2 + 0.16, 0.02);
  fuseBoxGroup.add(conduitPipe);

  // Fuse bracket clips inside socket
  const clipL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), rustedIronMat);
  clipL.position.set(-0.1, -0.06, 0.082);
  fuseBoxGroup.add(clipL);
  const clipR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), rustedIronMat);
  clipR.position.set(0.1, -0.06, 0.082);
  fuseBoxGroup.add(clipR);

  // Installed glowing fuses (left slot = fuse 1, right slot = fuse 2)
  const installedFuseMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.2,
  });
  const fuseBoxInstalledMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.18, 8),
    installedFuseMat,
  );
  fuseBoxInstalledMesh.rotation.z = Math.PI / 2;
  fuseBoxInstalledMesh.position.set(0, -0.01, 0.09);
  fuseBoxInstalledMesh.visible = false;
  fuseBoxGroup.add(fuseBoxInstalledMesh);

  const fuseBoxInstalledMesh2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.18, 8),
    installedFuseMat,
  );
  fuseBoxInstalledMesh2.rotation.z = Math.PI / 2;
  fuseBoxInstalledMesh2.position.set(0, -0.11, 0.09);
  fuseBoxInstalledMesh2.visible = false;
  fuseBoxGroup.add(fuseBoxInstalledMesh2);

  root.add(fuseBoxGroup);

  // ── 4. ONE BLOCKY BED (left wall, composite group grounded at y = 0) ────
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-3.18, 0, 0.1); // aligns with BED_BOUNDS
  const bedW = 1.24;
  const bedL = 2.26;

  // Radial floor contact shadow beneath bed
  const bedShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(bedW + 0.65, bedL + 0.55),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  bedShadow.rotation.x = -Math.PI / 2;
  bedShadow.position.y = 0.012;
  bedGroup.add(bedShadow);

  // 4 rusted steel legs flush on floor (y = 0)
  const legH = 0.44;
  const legGeo = new THREE.BoxGeometry(0.09, legH, 0.09);
  for (const [lx, lz] of [
    [-bedW / 2 + 0.06, -bedL / 2 + 0.06],
    [bedW / 2 - 0.06, -bedL / 2 + 0.06],
    [-bedW / 2 + 0.06, bedL / 2 - 0.06],
    [bedW / 2 - 0.06, bedL / 2 - 0.06],
  ]) {
    const leg = new THREE.Mesh(legGeo, rustedIronMat);
    leg.position.set(lx, legH / 2, lz);
    leg.castShadow = !isSoftwareGl;
    bedGroup.add(leg);
  }

  // Metal frame deck & side rails
  const frameBase = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.08, bedL), rustedIronMat);
  frameBase.position.y = legH + 0.02;
  bedGroup.add(frameBase);

  // Headboard (near front wall side) & low footboard
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.58, 0.08), darkIronMat);
  headboard.position.set(0, legH + 0.34, -bedL / 2 + 0.04);
  headboard.castShadow = !isSoftwareGl;
  bedGroup.add(headboard);

  const footboard = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.3, 0.08), darkIronMat);
  footboard.position.set(0, legH + 0.2, bedL / 2 - 0.04);
  bedGroup.add(footboard);

  // Stained mattress
  const mattressMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mattressMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.08, 0.24, bedL - 0.16), mattressMat);
  mattress.position.set(0, legH + 0.18, 0);
  mattress.castShadow = !isSoftwareGl;
  mattress.receiveShadow = !isSoftwareGl;
  bedGroup.add(mattress);

  // Rumpled dark blanket draped over lower two-thirds of mattress
  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.blanketMap,
    roughness: 0.96,
    metalness: 0.01,
  });
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.02, 0.1, bedL * 0.62), blanketMat);
  blanket.position.set(0.02, legH + 0.31, bedL * 0.14);
  bedGroup.add(blanket);

  const blanketSideFold = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, bedL * 0.55), blanketMat);
  blanketSideFold.position.set(bedW / 2 - 0.01, legH + 0.22, bedL * 0.15);
  bedGroup.add(blanketSideFold);

  // Dirty tilted pillow
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.pillowMap,
    roughness: 0.92,
    metalness: 0.01,
  });
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.44), pillowMat);
  pillow.position.set(-0.04, legH + 0.36, -bedL / 2 + 0.38);
  pillow.rotation.y = 0.08;
  pillow.rotation.x = 0.08;
  bedGroup.add(pillow);

  root.add(bedGroup);

  // ── 4B. BOOK ON THE BED NAMED "CELL 333" (multi-part composite group) ────
  const bookGroup = new THREE.Group();
  bookGroup.position.set(BOOK_POS.x, BOOK_POS.y, BOOK_POS.z);
  bookGroup.rotation.y = 1.18; // angled cleanly upright toward player standing beside bed

  const bookW = 0.34;
  const bookL = 0.44;
  const bookT = 0.085;

  // Back cover
  const bookBackMat = new THREE.MeshStandardMaterial({
    color: 0x1e1314,
    roughness: 0.88,
    metalness: 0.04,
  });
  const bookBack = new THREE.Mesh(new THREE.BoxGeometry(bookW, 0.015, bookL), bookBackMat);
  bookBack.position.y = 0.0075;
  bookGroup.add(bookBack);

  // Aged paper block inset from cover edges
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xc2b69e,
    roughness: 0.95,
    metalness: 0,
  });
  const bookPages = new THREE.Mesh(new THREE.BoxGeometry(bookW - 0.03, bookT - 0.03, bookL - 0.024), paperMat);
  bookPages.position.set(0.012, bookT / 2, 0);
  bookGroup.add(bookPages);

  // Spine binding along -X edge
  const bookSpine = new THREE.Mesh(new THREE.BoxGeometry(0.026, bookT, bookL), bookBackMat);
  bookSpine.position.set(-bookW / 2 + 0.013, bookT / 2, 0);
  bookGroup.add(bookSpine);

  // Front cover with crisp procedural "CELL 333" texture
  const bookCoverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bookCoverMap,
    emissive: 0x260809,
    emissiveMap: textures.bookCoverMap,
    emissiveIntensity: 0.35,
    roughness: 0.78,
    metalness: 0.08,
  });
  const bookTop = new THREE.Mesh(new THREE.BoxGeometry(bookW, 0.016, bookL), [
    bookBackMat,
    bookBackMat,
    bookCoverMat,
    bookBackMat,
    bookBackMat,
    bookBackMat,
  ]);
  bookTop.position.y = bookT - 0.008;
  bookTop.castShadow = !isSoftwareGl;
  bookGroup.add(bookTop);

  // Tiny reference point above book for player look-at check
  const bookTargetPoint = new THREE.Object3D();
  bookTargetPoint.position.set(0, 0.09, 0);
  bookGroup.add(bookTargetPoint);

  root.add(bookGroup);

  // ── 5. WALL CLOCK SHOWING 3:33 (mounted prominently left of iron door) ────
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-2.22, 2.18, DOOR_Z + 0.03);

  const clockBezel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.78, 0.12), darkIronMat);
  clockGroup.add(clockBezel);

  const clockFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.clockFaceMap,
    emissive: 0x3d090b,
    emissiveMap: textures.clockFaceMap,
    emissiveIntensity: 0.62,
    roughness: 0.5,
    metalness: 0.08,
  });
  const clockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), clockFaceMat);
  clockFace.position.z = 0.064;
  clockGroup.add(clockFace);

  root.add(clockGroup);

  // ── 6. RED BLINKING CEILING LIGHT FIXTURE (center ceiling) ───────────────
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, ROOM_HEIGHT, -0.5);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.54), darkIronMat);
  canopy.position.y = -0.07;
  lampGroup.add(canopy);

  const ceilingBulbMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1616,
    emissiveIntensity: 2.4,
    roughness: 0.22,
    metalness: 0.05,
  });
  const bulbDome = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.26), ceilingBulbMat);
  bulbDome.position.y = -0.24;
  lampGroup.add(bulbDome);

  // Protective blocky cage bars around red dome
  const cageBarGeo = new THREE.BoxGeometry(0.03, 0.3, 0.03);
  for (const [bx, bz] of [
    [-0.17, -0.17],
    [0.17, -0.17],
    [-0.17, 0.17],
    [0.17, 0.17],
  ]) {
    const bar = new THREE.Mesh(cageBarGeo, rustedIronMat);
    bar.position.set(bx, -0.25, bz);
    lampGroup.add(bar);
  }
  const cageBottom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.38), rustedIronMat);
  cageBottom.position.y = -0.39;
  lampGroup.add(cageBottom);

  const ceilingRedLight = new THREE.PointLight(0xff1e1e, 3.8, 12.5, 1.45);
  ceilingRedLight.position.set(0, -0.46, 0);
  lampGroup.add(ceilingRedLight);

  root.add(lampGroup);

  // ── 7. THE PHANTOM (tall black blocky figure, only 2 red glowing eyes) ────
  const phantomGroup = new THREE.Group();
  const phantomBodyMat = new THREE.MeshStandardMaterial({
    color: 0x050507,
    roughness: 0.9,
    metalness: 0.1,
  });
  const phantomShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  phantomShadow.rotation.x = -Math.PI / 2;
  phantomShadow.position.y = 0.015;
  phantomGroup.add(phantomShadow);

  // Long spindly black legs pivoted at hip (y = 1.04)
  const legGeom = new THREE.BoxGeometry(0.22, 1.04, 0.24);
  const phantomLeftLeg = new THREE.Group();
  phantomLeftLeg.position.set(-0.18, 1.04, 0);
  const lLegMesh = new THREE.Mesh(legGeom, phantomBodyMat);
  lLegMesh.position.y = -0.52;
  lLegMesh.castShadow = !isSoftwareGl;
  phantomLeftLeg.add(lLegMesh);
  phantomGroup.add(phantomLeftLeg);

  const phantomRightLeg = new THREE.Group();
  phantomRightLeg.position.set(0.18, 1.04, 0);
  const rLegMesh = new THREE.Mesh(legGeom, phantomBodyMat);
  rLegMesh.position.y = -0.52;
  rLegMesh.castShadow = !isSoftwareGl;
  phantomRightLeg.add(rLegMesh);
  phantomGroup.add(phantomRightLeg);

  // Tall gaunt torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.96, 0.34), phantomBodyMat);
  torso.position.y = 1.52;
  torso.castShadow = !isSoftwareGl;
  phantomGroup.add(torso);

  // Broad hunched shoulder bar
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.38), phantomBodyMat);
  shoulders.position.y = 1.94;
  phantomGroup.add(shoulders);

  // Unnaturally long blocky hanging arms pivoted at shoulders
  const armGeom = new THREE.BoxGeometry(0.18, 1.32, 0.2);
  const phantomLeftArm = new THREE.Group();
  phantomLeftArm.position.set(-0.46, 1.92, 0);
  const lArmMesh = new THREE.Mesh(armGeom, phantomBodyMat);
  lArmMesh.position.y = -0.66;
  phantomLeftArm.add(lArmMesh);
  phantomGroup.add(phantomLeftArm);

  const phantomRightArm = new THREE.Group();
  phantomRightArm.position.set(0.46, 1.92, 0);
  const rArmMesh = new THREE.Mesh(armGeom, phantomBodyMat);
  rArmMesh.position.y = -0.66;
  phantomRightArm.add(rArmMesh);
  phantomGroup.add(phantomRightArm);

  // Tall rectangular head with ONLY 2 glowing red eyes piercing through fog
  const phantomHead = new THREE.Group();
  phantomHead.position.set(0, 2.04, 0);

  const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.38), phantomBodyMat);
  headBlock.position.y = 0.22;
  phantomHead.add(headBlock);

  const eyeGlowTex = createEyeGlowTexture();
  extraTextures.push(eyeGlowTex);
  const eyeCoreMat = new THREE.MeshBasicMaterial({
    color: 0xff1c1c,
    fog: false,
  });
  const eyeHaloMat = new THREE.MeshBasicMaterial({
    map: eyeGlowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const eyeCoreGeo = new THREE.BoxGeometry(0.095, 0.048, 0.02);
  const eyeHaloGeo = new THREE.PlaneGeometry(0.28, 0.22);

  for (const ex of [-0.095, 0.095]) {
    const core = new THREE.Mesh(eyeCoreGeo, eyeCoreMat);
    core.position.set(ex, 0.24, 0.195);
    phantomHead.add(core);

    const halo = new THREE.Mesh(eyeHaloGeo, eyeHaloMat);
    halo.position.set(ex, 0.24, 0.215);
    phantomHead.add(halo);
  }

  // Subtle crimson eye bounce light so eyes illuminate nearby iron door bars & face
  const phantomEyeLight = new THREE.PointLight(0xff1414, 0.9, 3.6, 1.8);
  phantomEyeLight.position.set(0, 0.24, 0.34);
  phantomHead.add(phantomEyeLight);

  phantomGroup.add(phantomHead);

  // Reference point at chest/eye height for torch angle & raycast checks
  const phantomTargetPoint = new THREE.Object3D();
  phantomTargetPoint.position.set(0, 1.98, 0.12);
  phantomGroup.add(phantomTargetPoint);

  // Simplified invisible hitbox for raycast LOS verification
  const phantomHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 2.35, 0.48),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  phantomHitBox.position.set(0, 1.25, 0);
  phantomGroup.add(phantomHitBox);

  root.add(phantomGroup);

  // ── 8. BIG-HEAD CREATURE (stands in Second Room, blocky body + very big head + red eyes)
  const bigHeadGroup = new THREE.Group();
  bigHeadGroup.position.set(BIG_HEAD_START_POS.x, 0, BIG_HEAD_START_POS.z);

  const bhBodyMat = new THREE.MeshStandardMaterial({
    color: 0x241e20,
    roughness: 0.9,
    metalness: 0.08,
  });
  const bhSkinMat = new THREE.MeshStandardMaterial({
    color: 0x5c5354,
    roughness: 0.82,
    metalness: 0.04,
  });
  const bhMouthMat = new THREE.MeshStandardMaterial({
    color: 0x10080a,
    roughness: 0.95,
    metalness: 0,
  });

  // Ground contact shadow
  const bhShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    }),
  );
  bhShadow.rotation.x = -Math.PI / 2;
  bhShadow.position.y = 0.016;
  bigHeadGroup.add(bhShadow);

  // Squat blocky legs pivoted at hip (y = 0.64)
  const bhLegGeo = new THREE.BoxGeometry(0.28, 0.64, 0.3);
  const bigHeadLeftLeg = new THREE.Group();
  bigHeadLeftLeg.position.set(-0.22, 0.64, 0);
  const bhLLeg = new THREE.Mesh(bhLegGeo, bhBodyMat);
  bhLLeg.position.y = -0.32;
  bhLLeg.castShadow = !isSoftwareGl;
  bigHeadLeftLeg.add(bhLLeg);
  bigHeadGroup.add(bigHeadLeftLeg);

  const bigHeadRightLeg = new THREE.Group();
  bigHeadRightLeg.position.set(0.22, 0.64, 0);
  const bhRLeg = new THREE.Mesh(bhLegGeo, bhBodyMat);
  bhRLeg.position.y = -0.32;
  bhRLeg.castShadow = !isSoftwareGl;
  bigHeadRightLeg.add(bhRLeg);
  bigHeadGroup.add(bigHeadRightLeg);

  // Squat blocky torso
  const bhTorso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 0.46), bhBodyMat);
  bhTorso.position.y = 1.04;
  bhTorso.castShadow = !isSoftwareGl;
  bigHeadGroup.add(bhTorso);

  // Thick swinging blocky arms
  const bhArmGeo = new THREE.BoxGeometry(0.24, 0.78, 0.24);
  const bigHeadLeftArm = new THREE.Group();
  bigHeadLeftArm.position.set(-0.52, 1.38, 0);
  const bhLArm = new THREE.Mesh(bhArmGeo, bhSkinMat);
  bhLArm.position.y = -0.39;
  bigHeadLeftArm.add(bhLArm);
  bigHeadGroup.add(bigHeadLeftArm);

  const bigHeadRightArm = new THREE.Group();
  bigHeadRightArm.position.set(0.52, 1.38, 0);
  const bhRArm = new THREE.Mesh(bhArmGeo, bhSkinMat);
  bhRArm.position.y = -0.39;
  bigHeadRightArm.add(bhRArm);
  bigHeadGroup.add(bigHeadRightArm);

  // VERY BIG blocky head (1.24 x 1.16 x 1.12 — wider than shoulders!)
  const bigHeadHead = new THREE.Group();
  bigHeadHead.position.set(0, 1.44, 0);

  const headCube = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.16, 1.12), bhSkinMat);
  headCube.position.y = 0.58;
  headCube.castShadow = !isSoftwareGl;
  bigHeadHead.add(headCube);

  // Heavy furrowed brow ridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.16, 0.22), bhBodyMat);
  brow.position.set(0, 0.88, 0.52);
  bigHeadHead.add(brow);

  // Dark gaping mouth slit
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.06), bhMouthMat);
  mouth.position.set(0, 0.26, 0.55);
  bigHeadHead.add(mouth);

  // 2 huge glowing red eyes (unmistakable across the dark second room)
  const bhEyeCoreGeo = new THREE.BoxGeometry(0.24, 0.14, 0.04);
  const bhEyeHaloGeo = new THREE.PlaneGeometry(0.52, 0.38);
  for (const ex of [-0.3, 0.3]) {
    const core = new THREE.Mesh(bhEyeCoreGeo, eyeCoreMat);
    core.position.set(ex, 0.68, 0.56);
    bigHeadHead.add(core);

    const halo = new THREE.Mesh(bhEyeHaloGeo, eyeHaloMat);
    halo.position.set(ex, 0.68, 0.59);
    bigHeadHead.add(halo);
  }

  const bhEyeLight = new THREE.PointLight(0xff1414, 1.45, 5.2, 1.6);
  bhEyeLight.position.set(0, 0.68, 0.86);
  bigHeadHead.add(bhEyeLight);

  bigHeadGroup.add(bigHeadHead);
  root.add(bigHeadGroup);

  // ── 9. FINAL ROOM 333 (big boss room: 14 x 14 x 4.6) ─────────────────────
  const r3FloorMat = makeRepeatedMaterial(textures.floorMap, textures.floorRoughnessMap, 7, 7, 0.88, 0.08, 0x807675);
  const r3Floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM3_WIDTH, ROOM3_DEPTH), r3FloorMat);
  r3Floor.rotation.x = -Math.PI / 2;
  r3Floor.position.set(0, 0.006, ROOM3_CENTER_Z);
  r3Floor.receiveShadow = !isSoftwareGl;
  root.add(r3Floor);

  const r3CeilMat = makeRepeatedMaterial(textures.ceilingMap, null, 7, 7, 0.96, 0.02, 0x766f6e);
  const r3Ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM3_WIDTH, ROOM3_DEPTH), r3CeilMat);
  r3Ceil.rotation.x = Math.PI / 2;
  r3Ceil.position.set(0, ROOM3_HEIGHT, ROOM3_CENTER_Z);
  root.add(r3Ceil);

  const r3WallMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 7, 2.4, 0.94, 0.04, 0x827775);
  const r3BackWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM3_WIDTH, ROOM3_HEIGHT), r3WallMat);
  r3BackWall.position.set(0, ROOM3_HEIGHT / 2, ROOM3_END_Z);
  root.add(r3BackWall);

  const r3LeftWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM3_DEPTH, ROOM3_HEIGHT), r3WallMat);
  r3LeftWall.position.set(-ROOM3_HALF_W, ROOM3_HEIGHT / 2, ROOM3_CENTER_Z);
  r3LeftWall.rotation.y = Math.PI / 2;
  root.add(r3LeftWall);

  const r3RightWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM3_DEPTH, ROOM3_HEIGHT), r3WallMat);
  r3RightWall.position.set(ROOM3_HALF_W, ROOM3_HEIGHT / 2, ROOM3_CENTER_Z);
  r3RightWall.rotation.y = -Math.PI / 2;
  root.add(r3RightWall);

  // Front wall segments of Final Room 333 framing archway back to Room 2
  const r3FrontSegW = (ROOM3_WIDTH - r3ArchW) / 2;
  const r3FrontSegMat = makeRepeatedMaterial(textures.wallMap, textures.wallRoughnessMap, 2.6, 2.4, 0.94, 0.04, 0x7d7270);
  const r3FrontL = new THREE.Mesh(new THREE.PlaneGeometry(r3FrontSegW, ROOM3_HEIGHT), r3FrontSegMat);
  r3FrontL.position.set(-(r3ArchW / 2 + r3FrontSegW / 2), ROOM3_HEIGHT / 2, ROOM3_START_Z);
  r3FrontL.rotation.y = Math.PI;
  root.add(r3FrontL);
  const r3FrontR = new THREE.Mesh(new THREE.PlaneGeometry(r3FrontSegW, ROOM3_HEIGHT), r3FrontSegMat);
  r3FrontR.position.set(r3ArchW / 2 + r3FrontSegW / 2, ROOM3_HEIGHT / 2, ROOM3_START_Z);
  r3FrontR.rotation.y = Math.PI;
  root.add(r3FrontR);
  const r3FrontTopH = ROOM3_HEIGHT - r3ArchH;
  const r3FrontTop = new THREE.Mesh(new THREE.PlaneGeometry(r3ArchW, r3FrontTopH), r3FrontSegMat);
  r3FrontTop.position.set(0, r3ArchH + r3FrontTopH / 2, ROOM3_START_Z);
  r3FrontTop.rotation.y = Math.PI;
  root.add(r3FrontTop);

  // Wall pilasters & overhead steel ceiling beams for massive industrial Room 333 feel
  for (const pz of [-28.0, -31.8, -35.6]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM3_WIDTH, 0.28, 0.34), darkIronMat);
    beam.position.set(0, ROOM3_HEIGHT - 0.14, pz);
    root.add(beam);

    const pilL = new THREE.Mesh(new THREE.BoxGeometry(0.42, ROOM3_HEIGHT, 0.42), colMat);
    pilL.position.set(-ROOM3_HALF_W + 0.21, ROOM3_HEIGHT / 2, pz);
    root.add(pilL);

    const pilR = new THREE.Mesh(new THREE.BoxGeometry(0.42, ROOM3_HEIGHT, 0.42), colMat);
    pilR.position.set(ROOM3_HALF_W - 0.21, ROOM3_HEIGHT / 2, pz);
    root.add(pilR);
  }

  // Room 333 center red blinking ceiling lamp (illuminates Phantom standing in middle)
  const r3LampGroup = new THREE.Group();
  r3LampGroup.position.set(0, ROOM3_HEIGHT, ROOM3_CENTER_Z);
  const r3Canopy = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.76), darkIronMat);
  r3Canopy.position.y = -0.09;
  r3LampGroup.add(r3Canopy);
  const room3BulbMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1414,
    emissiveIntensity: 2.6,
    roughness: 0.22,
    metalness: 0.05,
  });
  const r3Bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.36), room3BulbMat);
  r3Bulb.position.y = -0.32;
  r3LampGroup.add(r3Bulb);
  const room3CenterLight = new THREE.PointLight(0xff1e22, 4.6, 20, 1.35);
  room3CenterLight.position.set(0, -0.62, 0);
  r3LampGroup.add(room3CenterLight);
  root.add(r3LampGroup);

  // Subtle entrance battery pickup so the final torch-management fight is fair
  const finalBatteryGroup = batteryPickupGroup.clone(true);
  finalBatteryGroup.position.set(FINAL_BATTERY_POS.x, 0.28, FINAL_BATTERY_POS.z);
  finalBatteryGroup.visible = true;
  root.add(finalBatteryGroup);

  // 3 final fuses placed on crates around Room 333
  const finalFuseGroups: THREE.Group[] = [];
  for (const fp of FINAL_FUSE_POSITIONS) {
    const fCrate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.5, 0.84), crateMat);
    fCrate.position.set(fp.x, 0.25, fp.z);
    fCrate.castShadow = !isSoftwareGl;
    root.add(fCrate);

    const fg = fusePickupGroup.clone(true);
    fg.position.set(fp.x, 0.68, fp.z);
    fg.visible = true;
    root.add(fg);
    finalFuseGroups.push(fg);
  }

  // ── 9B. IRON CAGE IN CORNER (back-right of Final Room 333) ───────────────
  const cageGroup = new THREE.Group();
  cageGroup.position.set(CAGE_POS.x, 0, CAGE_POS.z);
  const cHalf = CAGE_HALF_SIZE; // 1.15 -> 2.3x2.3m cage
  const cH = 2.75;

  const cageShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(cHalf * 2.5, cHalf * 2.5),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    }),
  );
  cageShadow.rotation.x = -Math.PI / 2;
  cageShadow.position.y = 0.014;
  cageGroup.add(cageShadow);

  // Steel base plate & top roof frame
  const cageBase = new THREE.Mesh(new THREE.BoxGeometry(cHalf * 2 + 0.14, 0.08, cHalf * 2 + 0.14), darkIronMat);
  cageBase.position.y = 0.04;
  cageGroup.add(cageBase);

  const cageTop = new THREE.Mesh(new THREE.BoxGeometry(cHalf * 2 + 0.16, 0.14, cHalf * 2 + 0.16), darkIronMat);
  cageTop.position.y = cH;
  cageGroup.add(cageTop);

  // 4 corner posts
  const cPostGeo = new THREE.BoxGeometry(0.11, cH, 0.11);
  for (const [cx, cz] of [
    [-cHalf, -cHalf],
    [cHalf, -cHalf],
    [-cHalf, cHalf],
    [cHalf, cHalf],
  ]) {
    const post = new THREE.Mesh(cPostGeo, darkIronMat);
    post.position.set(cx, cH / 2, cz);
    cageGroup.add(post);
  }

  // Vertical bars on Back (-Z), Left (-X), and Right (+X) walls of cage
  const cBarGeo = new THREE.BoxGeometry(0.045, cH - 0.12, 0.045);
  const barSteps = [-0.72, -0.36, 0, 0.36, 0.72];
  for (const o of barSteps) {
    const bBack = new THREE.Mesh(cBarGeo, darkIronMat);
    bBack.position.set(o, cH / 2, -cHalf);
    cageGroup.add(bBack);
    const bLeft = new THREE.Mesh(cBarGeo, darkIronMat);
    bLeft.position.set(-cHalf, cH / 2, o);
    cageGroup.add(bLeft);
    const bRight = new THREE.Mesh(cBarGeo, darkIronMat);
    bRight.position.set(cHalf, cH / 2, o);
    cageGroup.add(bRight);
  }
  // Horizontal mid crossbars on fixed sides
  const sideCrossZ = new THREE.Mesh(new THREE.BoxGeometry(cHalf * 2, 0.055, 0.055), rustedIronMat);
  sideCrossZ.position.set(0, 1.32, -cHalf);
  cageGroup.add(sideCrossZ);
  const sideCrossL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, cHalf * 2), rustedIronMat);
  sideCrossL.position.set(-cHalf, 1.32, 0);
  cageGroup.add(sideCrossL);
  const sideCrossR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, cHalf * 2), rustedIronMat);
  sideCrossR.position.set(cHalf, 1.32, 0);
  cageGroup.add(sideCrossR);

  // Hinged front cage door facing room center (+Z side)
  const cageDoorPivot = new THREE.Group();
  cageDoorPivot.position.set(-cHalf + 0.06, 0, cHalf);
  const cDoorW = cHalf * 2 - 0.12;
  const cdTop = new THREE.Mesh(new THREE.BoxGeometry(cDoorW, 0.08, 0.06), darkIronMat);
  cdTop.position.set(cDoorW / 2, cH - 0.12, 0);
  cageDoorPivot.add(cdTop);
  const cdBot = new THREE.Mesh(new THREE.BoxGeometry(cDoorW, 0.08, 0.06), darkIronMat);
  cdBot.position.set(cDoorW / 2, 0.12, 0);
  cageDoorPivot.add(cdBot);
  const cdMid = new THREE.Mesh(new THREE.BoxGeometry(cDoorW, 0.06, 0.055), rustedIronMat);
  cdMid.position.set(cDoorW / 2, 1.32, 0);
  cageDoorPivot.add(cdMid);
  for (let i = 1; i <= 5; i++) {
    const db = new THREE.Mesh(new THREE.BoxGeometry(0.045, cH - 0.24, 0.045), darkIronMat);
    db.position.set((i / 6) * cDoorW, cH / 2, 0);
    cageDoorPivot.add(db);
  }
  const cagePadlockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.09), new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.9,
    roughness: 0.4,
    metalness: 0.6,
  }));
  cagePadlockMesh.position.set(cDoorW - 0.12, 1.32, 0.08);
  cageDoorPivot.add(cagePadlockMesh);
  cageGroup.add(cageDoorPivot);

  // Warm overhead cage beacon so trapped sister stands out clearly across the big room
  const cageBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 2.2,
    roughness: 0.25,
    metalness: 0.05,
  });
  const cageBulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), cageBulbMat);
  cageBulb.position.set(0, cH + 0.12, 0);
  cageGroup.add(cageBulb);
  const cageLight = new THREE.PointLight(0xffe4b5, 4.2, 11, 1.4);
  cageLight.position.set(0, cH + 0.65, 0.55);
  cageGroup.add(cageLight);

  root.add(cageGroup);

  // ── 9C. BLOCKY GIRL (SISTER) INSIDE CAGE ─────────────────────────────────
  const sisterGroup = new THREE.Group();
  sisterGroup.position.set(CAGE_POS.x, 0.08, CAGE_POS.z + 0.15);

  const sisSkinMat = new THREE.MeshStandardMaterial({
    color: 0xe6bfa0,
    roughness: 0.78,
    metalness: 0.02,
  });
  const sisDressMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.88,
    metalness: 0.02,
  });
  const sisHairMat = new THREE.MeshStandardMaterial({
    color: 0x2b1a14,
    roughness: 0.9,
    metalness: 0.04,
  });
  const sisShoeMat = new THREE.MeshStandardMaterial({
    color: 0x29201c,
    roughness: 0.85,
    metalness: 0.06,
  });
  const sisEyeMat = new THREE.MeshBasicMaterial({ color: 0x161212 });

  // Blocky legs & shoes
  for (const lx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.15), sisSkinMat);
    leg.position.set(lx, 0.28, 0);
    sisterGroup.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.2), sisShoeMat);
    shoe.position.set(lx, 0.05, 0.02);
    sisterGroup.add(shoe);
  }

  // Blocky flared pale-blue dress torso (distinct readable silhouette in dark room)
  const sisSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.32), sisDressMat);
  sisSkirt.position.set(0, 0.56, 0);
  sisterGroup.add(sisSkirt);
  const sisTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.26), sisDressMat);
  sisTorso.position.set(0, 0.92, 0);
  sisterGroup.add(sisTorso);

  // Arms pivoted at shoulders (reaching forward through bars calling for help)
  const sisArmGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
  const sisterLeftArm = new THREE.Group();
  sisterLeftArm.position.set(-0.25, 1.08, 0);
  const sLArm = new THREE.Mesh(sisArmGeo, sisSkinMat);
  sLArm.position.y = -0.22;
  sisterLeftArm.add(sLArm);
  sisterLeftArm.rotation.x = -0.95;
  sisterGroup.add(sisterLeftArm);

  const sisterRightArm = new THREE.Group();
  sisterRightArm.position.set(0.25, 1.08, 0);
  const sRArm = new THREE.Mesh(sisArmGeo, sisSkinMat);
  sRArm.position.y = -0.22;
  sisterRightArm.add(sRArm);
  sisterRightArm.rotation.x = -0.95;
  sisterGroup.add(sisterRightArm);

  // Blocky head with dark brown hair & ponytail
  const sisterHead = new THREE.Group();
  sisterHead.position.set(0, 1.15, 0);
  const sHeadCube = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), sisSkinMat);
  sHeadCube.position.y = 0.18;
  sisterHead.add(sHeadCube);
  const sHairTop = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.38), sisHairMat);
  sHairTop.position.y = 0.33;
  sisterHead.add(sHairTop);
  const sHairBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.14), sisHairMat);
  sHairBack.position.set(0, 0.14, -0.14);
  sisterHead.add(sHairBack);
  const sHairL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.34), sisHairMat);
  sHairL.position.set(-0.19, 0.16, -0.02);
  sisterHead.add(sHairL);
  const sHairR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.34), sisHairMat);
  sHairR.position.set(0.19, 0.16, -0.02);
  sisterHead.add(sHairR);
  const sPonytail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.12), sisHairMat);
  sPonytail.position.set(0, 0.04, -0.24);
  sisterHead.add(sPonytail);

  for (const ex of [-0.085, 0.085]) {
    const sEye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.02), sisEyeMat);
    sEye.position.set(ex, 0.19, 0.175);
    sisterHead.add(sEye);
  }
  const sMouth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.02), sisEyeMat);
  sMouth.position.set(0, 0.09, 0.175);
  sisterHead.add(sMouth);

  sisterGroup.add(sisterHead);
  root.add(sisterGroup);

  // ── 9D. CAGE 3-FUSE CONTROL BOX (grounded pedestal beside cage) ──────────
  const cageBoxGroup = new THREE.Group();
  cageBoxGroup.position.set(CAGE_BOX_POS.x, 0, CAGE_BOX_POS.z);

  const cbPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, CAGE_BOX_POS.y, 0.16), darkIronMat);
  cbPost.position.y = CAGE_BOX_POS.y / 2;
  cageBoxGroup.add(cbPost);

  const cbFoot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), darkIronMat);
  cbFoot.position.y = 0.04;
  cageBoxGroup.add(cbFoot);

  const cbCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.2), darkIronMat);
  cbCabinet.position.y = CAGE_BOX_POS.y;
  cageBoxGroup.add(cbCabinet);

  const cbLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cageBoxLabelMap,
      emissive: 0x452b06,
      emissiveMap: textures.cageBoxLabelMap,
      emissiveIntensity: 0.65,
      roughness: 0.55,
      metalness: 0.25,
    }),
  );
  cbLabel.position.set(0, CAGE_BOX_POS.y + 0.22, 0.105);
  cageBoxGroup.add(cbLabel);

  const cageBoxLedMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 2.2,
    roughness: 0.25,
    metalness: 0.1,
  });
  const cbLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.04), cageBoxLedMat);
  cbLed.position.set(0, CAGE_BOX_POS.y - 0.28, 0.105);
  cageBoxGroup.add(cbLed);

  const cageFuseMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sy = CAGE_BOX_POS.y + 0.02 - i * 0.1;
    const slotRecess = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.06, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.9, metalness: 0.2 }),
    );
    slotRecess.position.set(0, sy, 0.095);
    cageBoxGroup.add(slotRecess);

    const fMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.24, 8),
      installedFuseMat,
    );
    fMesh.rotation.z = Math.PI / 2;
    fMesh.position.set(0, sy, 0.118);
    fMesh.visible = false;
    cageBoxGroup.add(fMesh);
    cageFuseMeshes.push(fMesh);
  }
  root.add(cageBoxGroup);

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map && std.map !== textures.wallMap && std.map !== textures.floorMap && std.map !== textures.ceilingMap && std.map !== textures.ironDoorMap && std.map !== textures.mattressMap && std.map !== textures.blanketMap && std.map !== textures.pillowMap && std.map !== textures.clockFaceMap && std.map !== textures.cellSignMap && std.map !== textures.fuseBoxLabelMap && std.map !== textures.room333SignMap && std.map !== textures.cageBoxLabelMap && std.map !== textures.bookCoverMap && std.map !== textures.contactShadowMap) {
            std.map.dispose();
          }
          if (std.roughnessMap && std.roughnessMap !== textures.wallRoughnessMap && std.roughnessMap !== textures.floorRoughnessMap && std.roughnessMap !== textures.ironDoorRoughnessMap) {
            std.roughnessMap.dispose();
          }
          m.dispose();
        });
      }
    });
    extraTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    doorPivot,
    padlockMesh,
    ceilingBulbMat,
    ceilingRedLight,
    phantomGroup,
    phantomHead,
    phantomLeftLeg,
    phantomRightLeg,
    phantomLeftArm,
    phantomRightArm,
    phantomEyeLight,
    phantomTargetPoint,
    phantomHitBox,
    corridorAmbientLight,
    batteryPickupGroup,
    fusePickupGroup,
    fuse2PickupGroup,
    fuseBoxInstalledMesh,
    fuseBoxInstalledMesh2,
    fuseBoxLedMat,
    exitGlowLight,
    bookTargetPoint,
    bigHeadGroup,
    bigHeadHead,
    bigHeadLeftLeg,
    bigHeadRightLeg,
    bigHeadLeftArm,
    bigHeadRightArm,
    finalGateMesh,
    room3CenterLight,
    room3BulbMat,
    finalBatteryGroup,
    finalFuseGroups,
    cageDoorPivot,
    cagePadlockMesh,
    cageLight,
    cageBulbMat,
    cageBoxLedMat,
    cageFuseMeshes,
    sisterGroup,
    sisterHead,
    sisterLeftArm,
    sisterRightArm,
    dispose,
  };
}
