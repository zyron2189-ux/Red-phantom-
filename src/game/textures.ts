import * as THREE from 'three';

export interface ProceduralTextureSet {
  wallMap: THREE.CanvasTexture;
  wallRoughnessMap: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorRoughnessMap: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  ironDoorMap: THREE.CanvasTexture;
  ironDoorRoughnessMap: THREE.CanvasTexture;
  mattressMap: THREE.CanvasTexture;
  blanketMap: THREE.CanvasTexture;
  pillowMap: THREE.CanvasTexture;
  clockFaceMap: THREE.CanvasTexture;
  cellSignMap: THREE.CanvasTexture;
  fuseBoxLabelMap: THREE.CanvasTexture;
  room333SignMap: THREE.CanvasTexture;
  cageBoxLabelMap: THREE.CanvasTexture;
  bookCoverMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  pixelated = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (pixelated) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  } else {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createWallTextures(maxAnisotropy: number) {
  const size = 128;
  const [cCol, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const rand = mulberry32(3331);

  // Base dirty gray-green concrete
  ctx.fillStyle = '#383634';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Cinderblock rows (4 blocks tall x 2 wide per tile)
  const blockH = 32;
  const blockW = 64;
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 3; col++) {
      const x = col * blockW + offset;
      const y = row * blockH;
      const shade = Math.floor(46 + (rand() - 0.5) * 18);
      const r = shade + Math.floor(rand() * 5);
      const g = shade + Math.floor((rand() - 0.3) * 4);
      const b = shade - Math.floor(rand() * 5);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 2, y + 2, blockW - 4, blockH - 4);

      // Subtle mottled noise inside block
      for (let i = 0; i < 42; i++) {
        const nx = x + 2 + Math.floor(rand() * (blockW - 6));
        const ny = y + 2 + Math.floor(rand() * (blockH - 6));
        const ns = Math.floor(rand() * 4) + 2;
        const delta = rand() > 0.5 ? 10 : -11;
        ctx.fillStyle = `rgba(${Math.max(0, r + delta)},${Math.max(0, g + delta)},${Math.max(0, b + delta)},0.55)`;
        ctx.fillRect(nx, ny, ns, ns);
      }

      // Roughness patch
      const rv = Math.floor(195 + (rand() - 0.5) * 45);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x + 2, y + 2, blockW - 4, blockH - 4);

      // Dark mortar groove
      ctx.fillStyle = '#1b1918';
      ctx.fillRect(x, y, blockW, 2);
      ctx.fillRect(x, y, 2, blockH);
      rCtx.fillStyle = '#f2f2f2';
      rCtx.fillRect(x, y, blockW, 2);
      rCtx.fillRect(x, y, 2, blockH);
    }
  }

  // Dirty vertical grime & damp streaks
  for (let i = 0; i < 18; i++) {
    const sx = Math.floor(rand() * size);
    const sy = Math.floor(rand() * 35);
    const sw = 2 + Math.floor(rand() * 5);
    const sh = 24 + Math.floor(rand() * 75);
    const isRust = rand() > 0.65;
    const grad = ctx.createLinearGradient(0, sy, 0, sy + sh);
    if (isRust) {
      grad.addColorStop(0, 'rgba(68, 28, 20, 0.5)');
      grad.addColorStop(1, 'rgba(68, 28, 20, 0)');
    } else {
      grad.addColorStop(0, 'rgba(18, 16, 15, 0.55)');
      grad.addColorStop(1, 'rgba(18, 16, 15, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);

    // Wet streaks slightly lower roughness
    rCtx.fillStyle = 'rgba(125,125,125,0.28)';
    rCtx.fillRect(sx, sy, sw, sh * 0.6);
  }

  // Fine crack
  ctx.strokeStyle = 'rgba(14, 12, 11, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let cx = 24;
  let cy = 18;
  ctx.moveTo(cx, cy);
  for (let i = 0; i < 6; i++) {
    cx += (rand() - 0.35) * 14;
    cy += 8 + rand() * 12;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();

  const wallMap = configureTexture(cCol, true, maxAnisotropy, 1, 1, true);
  const wallRoughnessMap = configureTexture(cRough, false, maxAnisotropy, 1, 1, true);
  return { wallMap, wallRoughnessMap };
}

function createFloorTextures(maxAnisotropy: number) {
  const size = 128;
  const [cCol, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const rand = mulberry32(6662);

  ctx.fillStyle = '#262422';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  // 2x2 large concrete tiles per block
  const step = 64;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const x = tx * step;
      const y = ty * step;
      const v = Math.floor(35 + (rand() - 0.5) * 10);
      ctx.fillStyle = `rgb(${v + 2},${v},${v - 2})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);

      for (let i = 0; i < 70; i++) {
        const px = x + 2 + Math.floor(rand() * (step - 5));
        const py = y + 2 + Math.floor(rand() * (step - 5));
        const s = 2 + Math.floor(rand() * 3);
        const dv = rand() > 0.5 ? 9 : -8;
        ctx.fillStyle = `rgba(${Math.max(0, v + dv)},${Math.max(0, v + dv - 1)},${Math.max(0, v + dv - 2)},0.45)`;
        ctx.fillRect(px, py, s, s);
      }

      // Tile seam
      ctx.fillStyle = '#11100f';
      ctx.fillRect(x, y, step, 2);
      ctx.fillRect(x, y, 2, step);
    }
  }

  // Dark damp stain puddle patches (glossy contrast under torch light)
  for (let i = 0; i < 4; i++) {
    const px = 20 + rand() * 88;
    const py = 20 + rand() * 88;
    const rad = 14 + rand() * 18;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(10, 9, 8, 0.45)');
    g.addColorStop(1, 'rgba(10, 9, 8, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    const rg = rCtx.createRadialGradient(px, py, 2, px, py, rad);
    rg.addColorStop(0, 'rgba(65, 65, 65, 0.85)');
    rg.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const floorMap = configureTexture(cCol, true, maxAnisotropy, 4, 3, true);
  const floorRoughnessMap = configureTexture(cRough, false, maxAnisotropy, 4, 3, true);
  return { floorMap, floorRoughnessMap };
}

function createCeilingTexture(maxAnisotropy: number) {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(911);

  ctx.fillStyle = '#201e1d';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 3 + Math.floor(rand() * 8);
    const h = 3 + Math.floor(rand() * 8);
    const v = Math.floor(24 + rand() * 20);
    ctx.fillStyle = `rgba(${v},${v - 1},${v - 2},0.55)`;
    ctx.fillRect(x, y, w, h);
  }

  // Seams
  ctx.fillStyle = '#0e0d0c';
  ctx.fillRect(0, 0, size, 3);
  ctx.fillRect(0, 64, size, 3);
  ctx.fillRect(0, 0, 3, size);
  ctx.fillRect(64, 0, 3, size);

  return configureTexture(c, true, maxAnisotropy, 4, 3, true);
}

function createIronDoorTextures(maxAnisotropy: number) {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const [rC, rCtx] = makeCanvas(size, size);
  const rand = mulberry32(3334);

  // Heavy dark oxidized iron
  ctx.fillStyle = '#2c2f32';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#969696';
  rCtx.fillRect(0, 0, size, size);

  // Horizontal metal wear & grime
  for (let i = 0; i < 240; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 4 + Math.floor(rand() * 18);
    const h = 2 + Math.floor(rand() * 4);
    const rust = rand() > 0.58;
    ctx.fillStyle = rust
      ? `rgba(74, 32, 20, ${0.22 + rand() * 0.35})`
      : `rgba(20, 22, 24, ${0.25 + rand() * 0.3})`;
    ctx.fillRect(x, y, w, h);

    if (rust) {
      rCtx.fillStyle = 'rgba(215,215,215,0.5)';
      rCtx.fillRect(x, y, w, h);
    }
  }

  // Border plate rivets
  ctx.strokeStyle = '#181a1c';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  for (let i = 14; i < size - 8; i += 20) {
    for (const [rx, ry] of [
      [10, i],
      [size - 10, i],
    ]) {
      ctx.fillStyle = '#4a4e52';
      ctx.fillRect(rx - 2, ry - 2, 4, 4);
      ctx.fillStyle = '#121314';
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  // Scratch marks across door interior
  ctx.strokeStyle = 'rgba(130, 128, 122, 0.32)';
  ctx.lineWidth = 1.5;
  for (let s = 0; s < 5; s++) {
    const sx = 34 + s * 7;
    ctx.beginPath();
    ctx.moveTo(sx, 26 + rand() * 10);
    ctx.lineTo(sx - 2 + rand() * 4, 72 + rand() * 22);
    ctx.stroke();
  }

  const ironDoorMap = configureTexture(c, true, maxAnisotropy, 1, 1, true);
  const ironDoorRoughnessMap = configureTexture(rC, false, maxAnisotropy, 1, 1, true);
  return { ironDoorMap, ironDoorRoughnessMap };
}

function createBedTextures(maxAnisotropy: number) {
  const rand = mulberry32(444);

  // Stained ticking mattress
  const [mC, mCtx] = makeCanvas(64, 64);
  mCtx.fillStyle = '#5c5850';
  mCtx.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 6) {
    mCtx.fillStyle = x % 12 === 0 ? 'rgba(42,40,38,0.35)' : 'rgba(110,104,92,0.18)';
    mCtx.fillRect(x, 0, 2, 64);
  }
  for (let i = 0; i < 6; i++) {
    const sx = rand() * 64;
    const sy = rand() * 64;
    const g = mCtx.createRadialGradient(sx, sy, 2, sx, sy, 14 + rand() * 10);
    g.addColorStop(0, 'rgba(38, 28, 22, 0.5)');
    g.addColorStop(1, 'rgba(38, 28, 22, 0)');
    mCtx.fillStyle = g;
    mCtx.beginPath();
    mCtx.arc(sx, sy, 22, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Rough dark wool blanket
  const [bC, bCtx] = makeCanvas(64, 64);
  bCtx.fillStyle = '#2d2f33';
  bCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const d = (rand() - 0.5) * 14;
      bCtx.fillStyle = `rgb(${Math.max(10, 44 + d)},${Math.max(10, 45 + d)},${Math.max(10, 49 + d)})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }
  // Faded red stripe across blanket edge
  bCtx.fillStyle = '#5c1d1f';
  bCtx.fillRect(0, 10, 64, 4);
  bCtx.fillRect(0, 16, 64, 2);

  // Dirty pillow
  const [pC, pCtx] = makeCanvas(64, 64);
  pCtx.fillStyle = '#6c665b';
  pCtx.fillRect(0, 0, 64, 64);
  const pg = pCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  pg.addColorStop(0, 'rgba(54, 44, 36, 0.55)');
  pg.addColorStop(1, 'rgba(110, 102, 92, 0)');
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 64, 64);

  return {
    mattressMap: configureTexture(mC, true, maxAnisotropy, 1, 2, true),
    blanketMap: configureTexture(bC, true, maxAnisotropy, 1, 1, true),
    pillowMap: configureTexture(pC, true, maxAnisotropy, 1, 1, true),
  };
}

function createClockFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);

  // Grimy aged dial
  ctx.fillStyle = '#cfc5b0';
  ctx.fillRect(0, 0, size, size);

  const g = ctx.createRadialGradient(size / 2, size / 2, 30, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(210, 198, 174, 0)');
  g.addColorStop(0.76, 'rgba(92, 74, 58, 0.25)');
  g.addColorStop(1, 'rgba(30, 22, 18, 0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Inner ring
  ctx.strokeStyle = '#1b1614';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Tick marks
  const cx = size / 2;
  const cy = size / 2;
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const rOuter = 104;
    const rInner = isHour ? 86 : 96;
    ctx.strokeStyle = isHour ? '#141110' : '#4a433c';
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Numerals 12, 3, 6, 9
  ctx.fillStyle = '#141110';
  ctx.font = 'bold 30px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('12', cx, cy - 68);
  ctx.fillText('3', cx + 69, cy + 2);
  ctx.fillText('6', cx, cy + 72);
  ctx.fillText('9', cx - 69, cy + 2);

  // Crisp blood-red stamped digital readout so 3:33 is unmistakably readable even in fog
  ctx.fillStyle = '#150506';
  ctx.fillRect(cx - 44, cy + 22, 88, 30);
  ctx.strokeStyle = '#5c1417';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 44, cy + 22, 88, 30);
  ctx.fillStyle = '#ff2226';
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.fillText('3:33', cx, cy + 38);

  // Hour hand frozen at 3:33 (3 + 33/60 = 3.55 hours)
  const hourAngle = (3.55 / 12) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#120f0e';
  ctx.lineWidth = 10;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(hourAngle) * 52, cy + Math.sin(hourAngle) * 52);
  ctx.stroke();

  // Minute hand frozen at 33 minutes
  const minAngle = (33 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#120f0e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(minAngle) * 80, cy + Math.sin(minAngle) * 80);
  ctx.stroke();

  // Red second hand pointing at 33
  const secAngle = (33 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(secAngle) * 16, cy - Math.sin(secAngle) * 16);
  ctx.lineTo(cx + Math.cos(secAngle) * 86, cy + Math.sin(secAngle) * 86);
  ctx.stroke();

  // Center pin
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(cx - 6, cy - 6, 12, 12);

  // Diagonal glass crack across clock face
  ctx.strokeStyle = 'rgba(20, 16, 15, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 26);
  ctx.lineTo(86, 94);
  ctx.lineTo(138, 128);
  ctx.lineTo(186, 198);
  ctx.stroke();

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createCellSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 80);
  ctx.fillStyle = '#1b1817';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#4a3d38';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 72);

  // Dried rust smears
  ctx.fillStyle = 'rgba(110, 28, 22, 0.45)';
  ctx.fillRect(14, 52, 228, 14);

  ctx.fillStyle = '#d62828';
  ctx.font = 'bold 46px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CELL 333', 128, 42);

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createFuseBoxLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 64);
  ctx.fillStyle = '#1b1d1f';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#5a4326';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 58);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FUSE BOX', 64, 34);

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createRoom333SignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(320, 88);
  ctx.fillStyle = '#161112';
  ctx.fillRect(0, 0, 320, 88);
  ctx.strokeStyle = '#5c181a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 312, 80);

  ctx.fillStyle = 'rgba(130, 18, 22, 0.35)';
  ctx.fillRect(16, 58, 288, 16);

  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROOM 333', 160, 44);

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createCageBoxLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(160, 64);
  ctx.fillStyle = '#1a1d20';
  ctx.fillRect(0, 0, 160, 64);
  ctx.strokeStyle = '#6b4d24';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 154, 58);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAGE LOCK', 80, 34);

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBookCoverTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 256);

  // Dark weathered leather-cloth binding
  ctx.fillStyle = '#241819';
  ctx.fillRect(0, 0, 192, 256);

  const g = ctx.createRadialGradient(96, 128, 24, 96, 128, 160);
  g.addColorStop(0, 'rgba(62, 34, 34, 0.35)');
  g.addColorStop(1, 'rgba(10, 6, 7, 0.65)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 192, 256);

  // Spine crease line
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(18, 0, 5, 256);
  ctx.fillStyle = 'rgba(120, 90, 82, 0.25)';
  ctx.fillRect(23, 0, 2, 256);

  // Worn border frame
  ctx.strokeStyle = 'rgba(138, 42, 42, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 24, 140, 208);

  // Subtle grime stains
  ctx.fillStyle = 'rgba(92, 16, 18, 0.28)';
  ctx.beginPath();
  ctx.arc(146, 202, 28, 0, Math.PI * 2);
  ctx.fill();

  // Title: CELL 333
  ctx.fillStyle = '#d6c7b8';
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CELL', 102, 102);

  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 52px "Barlow Condensed", sans-serif';
  ctx.fillText('333', 102, 154);

  const tex = configureTexture(c, true, maxAnisotropy, 1, 1, false);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const { wallMap, wallRoughnessMap } = createWallTextures(maxAnisotropy);
  const { floorMap, floorRoughnessMap } = createFloorTextures(maxAnisotropy);
  const ceilingMap = createCeilingTexture(maxAnisotropy);
  const { ironDoorMap, ironDoorRoughnessMap } = createIronDoorTextures(maxAnisotropy);
  const { mattressMap, blanketMap, pillowMap } = createBedTextures(maxAnisotropy);
  const clockFaceMap = createClockFaceTexture(maxAnisotropy);
  const cellSignMap = createCellSignTexture(maxAnisotropy);
  const fuseBoxLabelMap = createFuseBoxLabelTexture(maxAnisotropy);
  const room333SignMap = createRoom333SignTexture(maxAnisotropy);
  const cageBoxLabelMap = createCageBoxLabelTexture(maxAnisotropy);
  const bookCoverMap = createBookCoverTexture(maxAnisotropy);
  const contactShadowMap = createContactShadowTexture();

  const all = [
    wallMap,
    wallRoughnessMap,
    floorMap,
    floorRoughnessMap,
    ceilingMap,
    ironDoorMap,
    ironDoorRoughnessMap,
    mattressMap,
    blanketMap,
    pillowMap,
    clockFaceMap,
    cellSignMap,
    fuseBoxLabelMap,
    room333SignMap,
    cageBoxLabelMap,
    bookCoverMap,
    contactShadowMap,
  ];

  return {
    wallMap,
    wallRoughnessMap,
    floorMap,
    floorRoughnessMap,
    ceilingMap,
    ironDoorMap,
    ironDoorRoughnessMap,
    mattressMap,
    blanketMap,
    pillowMap,
    clockFaceMap,
    cellSignMap,
    fuseBoxLabelMap,
    room333SignMap,
    cageBoxLabelMap,
    bookCoverMap,
    contactShadowMap,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
