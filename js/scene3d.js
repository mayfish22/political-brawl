// ============================================================================
// Three.js 3D Liuhe Night Market Stage Engine (2D Fighters in 3D Scene)
// ============================================================================

import * as THREE from './vendor/three.module.min.js';
import { W, H, GROUND_Y, PROP_DEFS } from './roster.js';

const WORLD_SCALE = 55; // 55 logical pixels = 1 Three.js world unit

export function toWorldX(x) {
  return (x - W * 0.5) / WORLD_SCALE;
}

export function toWorldY(y) {
  return (GROUND_Y - y) / WORLD_SCALE;
}

export function fromWorldX(wx) {
  return wx * WORLD_SCALE + W * 0.5;
}

function makeSignTexture(title, subtitle, bgColor, borderColor, textColor = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');

  // Neon sign background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);

  // Inner dark vignette
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Double neon border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.strokeStyle = '#ffffffaa';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  // Main Traditional Chinese sign title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = borderColor;
  ctx.shadowBlur = 14;
  ctx.font = '900 54px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#090d16';
  const titleY = subtitle ? 78 : 96;
  ctx.strokeText(title, c.width / 2, titleY);
  ctx.fillStyle = textColor;
  ctx.fillText(title, c.width / 2, titleY);

  if (subtitle) {
    ctx.shadowBlur = 6;
    ctx.font = '800 24px "Noto Sans TC", "Inter", sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4;
    ctx.strokeText(subtitle, c.width / 2, 138);
    ctx.fillText(subtitle, c.width / 2, 138);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeVerticalSignTexture(text, bgColor, borderColor, textColor = '#fef08a') {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 440;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 62px "Noto Sans TC", sans-serif';
  ctx.fillStyle = textColor;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 6;

  const chars = Array.from(text);
  const step = 360 / Math.max(1, chars.length);
  chars.forEach((ch, idx) => {
    const y = 40 + step * (idx + 0.5);
    ctx.strokeText(ch, 80, y);
    ctx.fillText(ch, 80, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1f2533';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle wet asphalt speckle & night-market sheen
  for (let i = 0; i < 600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
    ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }

  // Painted yellow night-market lane stripe near top & bottom
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 32, 256, 12);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(14, 250, 100, 14);
  ctx.fillRect(142, 250, 100, 14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCrackTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 7;
  const branches = [
    [[128, 128], [86, 92], [44, 62], [18, 42]],
    [[128, 128], [168, 96], [212, 74], [240, 54]],
    [[128, 128], [94, 174], [60, 218], [38, 240]],
    [[128, 128], [176, 168], [218, 206], [242, 232]],
    [[128, 128], [128, 66], [134, 22]],
    [[128, 128], [132, 186], [116, 238]]
  ];
  for (const pts of branches) {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2;
  for (const pts of branches) {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBadgeBillboardTexture(text, bgColor, strokeColor, textColor = '#fef08a') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(8, 12, 240, 104, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Noto Sans TC", sans-serif';
  ctx.fillStyle = textColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeText(text, 128, 64);
  ctx.fillText(text, 128, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPropMesh(kind, signShieldTex) {
  const g = new THREE.Group();

  if (kind === 'stool') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, metalness: 0.08 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.76), mat);
    seat.position.y = 0.68;
    g.add(seat);
    const hole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.13, 12),
      new THREE.MeshStandardMaterial({ color: 0x111827 })
    );
    hole.position.y = 0.685;
    g.add(hole);
    for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.1), mat);
      leg.position.set(lx, 0.34, lz);
      leg.rotation.z = lx > 0 ? -0.09 : 0.09;
      leg.rotation.x = lz > 0 ? 0.09 : -0.09;
      g.add(leg);
    }
  } else if (kind === 'wok') {
    const iron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), iron);
    bowl.position.y = 0.62;
    g.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 8, 20), iron);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.58;
    g.add(rim);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 10), wood);
    handle.rotation.z = -Math.PI * 0.38;
    handle.position.set(0.75, 0.72, 0);
    g.add(handle);
  } else if (kind === 'signshield') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.45, metalness: 0.4, roughness: 0.35 });
    const faceMat = new THREE.MeshStandardMaterial({
      map: signShieldTex,
      emissive: 0x22d3ee,
      emissiveMap: signShieldTex,
      emissiveIntensity: 0.45,
      roughness: 0.35
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.14), frameMat);
    frame.position.y = 0.72;
    g.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.2), faceMat);
    face.position.set(0, 0.72, 0.08);
    g.add(face);
    const backFace = face.clone();
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.08;
    g.add(backFace);
  } else if (kind === 'papaya') {
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 0.25, roughness: 0.3 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 0.3 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.84, 14), cupMat);
    cup.position.y = 0.44;
    g.add(cup);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), lidMat);
    lid.position.y = 0.85;
    g.add(lid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8), strawMat);
    straw.position.set(0.08, 1.12, 0);
    straw.rotation.z = -0.25;
    g.add(straw);
  } else if (kind === 'snack') {
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const foodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 0.2, roughness: 0.65 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.58), boxMat);
    box.position.y = 0.16;
    g.add(box);
    for (let i = 0; i < 4; i++) {
      const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14), foodMat);
      nugget.position.set(-0.22 + i * 0.15, 0.36, (i % 2 === 0 ? 0.08 : -0.08));
      g.add(nugget);
    }
    const skewer = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    skewer.position.set(0.24, 0.52, 0);
    skewer.rotation.z = -0.45;
    g.add(skewer);
  } else if (kind === 'gas') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.72 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.45 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.88, 16), bodyMat);
    body.position.y = 0.48;
    g.add(body);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), redMat);
    dome.position.y = 0.91;
    g.add(dome);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), redMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.24;
    g.add(collar);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8 }));
    valve.position.y = 1.28;
    g.add(valve);
  }

  return g;
}

export function createScene3D(glCanvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true
  });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f24);
  scene.fog = new THREE.FogExp2(0x0b132b, 0.021);

  const camera = new THREE.PerspectiveCamera(44, W / H, 0.5, 100);
  camera.position.set(0, 4.1, 15.6);
  camera.lookAt(0, 2.2, -1.5);

  // Lighting
  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x3b1d4a, 1.35);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.2);
  dirLight.position.set(4, 14, 10);
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
  rimLight.position.set(-8, 6, -8);
  scene.add(rimLight);

  const archGlow = new THREE.PointLight(0xf59e0b, 3.2, 22, 1.5);
  archGlow.position.set(0, 6.2, -4.6);
  scene.add(archGlow);

  const marketLights = [
    { x: -6.5, color: 0xf97316 },
    { x: 0, color: 0x22d3ee },
    { x: 6.5, color: 0xec4899 }
  ].map(({ x, color }) => {
    const l = new THREE.PointLight(color, 2.0, 14, 1.6);
    l.position.set(x, 3.6, -2.5);
    scene.add(l);
    return l;
  });

  // Night Sky Stars
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 160; i++) {
    starPos.push((Math.random() - 0.5) * 65, 8 + Math.random() * 20, -24 - Math.random() * 14);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfef08a, size: 0.16, transparent: true, opacity: 0.75 });
  scene.add(new THREE.Points(starGeo, starMat));

  // =========================================================================
  // 1. Background Kaohsiung Shophouses (騎樓) & Iconic Six-He Night Market Arch
  // =========================================================================
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -6.2);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x78350f, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.65 });

  for (const px of [-9.4, 9.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 8.6, 0.75), pillarMat);
    p.position.set(px, 4.3, 0);
    archGroup.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), goldMat);
    cap.position.set(px, 8.5, 0);
    archGroup.add(cap);
  }

  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(19.8, 1.4, 0.8), pillarMat);
  archBeam.position.set(0, 7.6, 0);
  archGroup.add(archBeam);

  const mainSignTex = makeSignTexture('六合觀光夜市', 'LIUHE NIGHT MARKET・高雄決戰', '#7f1d1d', '#fde047', '#fef08a');
  const mainSignMat = new THREE.MeshStandardMaterial({
    map: mainSignTex,
    emissive: 0xffffff,
    emissiveMap: mainSignTex,
    emissiveIntensity: 0.75,
    roughness: 0.25
  });
  const mainSign = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.8, 0.55), mainSignMat);
  mainSign.position.set(0, 7.5, 0.25);
  archGroup.add(mainSign);
  scene.add(archGroup);

  // Background Taiwanese Arcade Shophouses (騎樓)
  const buildingColors = [0x1e293b, 0x312e81, 0x334155, 0x1e3a5f, 0x2e1065, 0x27272a];
  const vertSigns = [
    ['高雄六合', '#991b1b', '#fde047'],
    ['海產熱炒', '#0e7490', '#67e8f9'],
    ['木瓜牛乳', '#9a3412', '#fdba74'],
    ['藥燉排骨', '#3f6212', '#bef264'],
    ['古早味冰', '#831843', '#f9a8d4'],
    ['彈珠夜市', '#1e40af', '#93c5fd']
  ];

  for (let i = 0; i < 6; i++) {
    const bx = -15 + i * 6.0;
    const bh = 9.5 + (i % 3) * 2.2;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0, -11.4);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, bh, 4.2),
      new THREE.MeshStandardMaterial({ color: buildingColors[i], roughness: 0.85 })
    );
    body.position.y = bh / 2;
    bGroup.add(body);

    // Glowing apartment windows
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65
    });
    const darkWinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    for (let row = 0; row < 3; row++) {
      for (let col = -1; col <= 1; col++) {
        const lit = (i + row + col) % 2 === 0;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), lit ? winMat : darkWinMat);
        win.position.set(col * 1.45, 3.6 + row * 2.1, 2.12);
        bGroup.add(win);
      }
    }

    // Vertical glowing neon sign
    const [txt, bg, bd] = vertSigns[i];
    const vTex = makeVerticalSignTexture(txt, bg, bd);
    const vSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 3.4, 0.32),
      new THREE.MeshStandardMaterial({ map: vTex, emissive: 0xffffff, emissiveMap: vTex, emissiveIntensity: 0.7 })
    );
    vSign.position.set(i % 2 === 0 ? 2.1 : -2.1, 5.4, 2.45);
    bGroup.add(vSign);
    scene.add(bGroup);
  }

  // Side sidewalk curbs
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const backSidewalk = new THREE.Mesh(new THREE.BoxGeometry(28, 0.36, 7.5), sidewalkMat);
  backSidewalk.position.set(0, -0.05, -7.8);
  scene.add(backSidewalk);

  // =========================================================================
  // 2. Overhead Swaying & Breakable Red Lanterns
  // =========================================================================
  const lanterns = [];
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    roughness: 0.3
  });
  const lanternCapMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.35 });

  for (const cz of [-2.6, 2.6]) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 24, 6),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    cable.rotation.z = Math.PI / 2;
    cable.position.set(0, 6.95, cz);
    scene.add(cable);

    for (let i = 0; i < 6; i++) {
      const lx = -8.8 + i * 3.52;
      const lg = new THREE.Group();
      lg.position.set(lx, 6.45, cz);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), lanternBulbMat);
      orb.scale.set(1, 1.25, 1);
      lg.add(orb);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 10), lanternCapMat);
      topCap.position.y = 0.4;
      lg.add(topCap);

      const botCap = topCap.clone();
      botCap.position.y = -0.4;
      lg.add(botCap);

      scene.add(lg);
      lanterns.push({
        mesh: lg,
        baseX: lx,
        baseY: 6.45,
        baseZ: cz,
        phase: i * 0.9 + cz,
        broken: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotSpeed: 0
      });
    }
  }

  // =========================================================================
  // 3. 7-Segment Destructible 3D Asphalt Terrain
  // =========================================================================
  const asphaltTex = makeAsphaltTexture();
  const crackTex = makeCrackTexture();
  const TERRAIN_COUNT = 7;
  const SEG_W = 23.1 / TERRAIN_COUNT; // 3.30 world units (~181.5 px each)
  const terrainSegments = [];

  for (let i = 0; i < TERRAIN_COUNT; i++) {
    const wx = -11.55 + SEG_W * (i + 0.5);
    const group = new THREE.Group();
    group.position.set(wx, 0, 0);

    // Asphalt road slab
    const slabMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.72,
      metalness: 0.08
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(SEG_W - 0.03, 0.44, 8.4), slabMat);
    slab.position.y = -0.22;
    group.add(slab);

    // Underground crater pit & glowing pipe revealed on collapse
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.95 });
    const pit = new THREE.Mesh(new THREE.BoxGeometry(SEG_W - 0.1, 0.35, 7.8), pitMat);
    pit.position.y = -0.58;
    group.add(pit);

    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, SEG_W - 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.65, metalness: 0.6 })
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, -0.34, 0.4);
    pipe.visible = false;
    group.add(pipe);

    // Crack overlay
    const crackMat = new THREE.MeshBasicMaterial({
      map: crackTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    const crackMesh = new THREE.Mesh(new THREE.PlaneGeometry(SEG_W - 0.2, 4.4), crackMat);
    crackMesh.rotation.x = -Math.PI / 2;
    crackMesh.position.y = 0.025;
    crackMesh.visible = false;
    group.add(crackMesh);

    // Jagged crater rubble rim (visible when collapsed)
    const craterRim = new THREE.Group();
    const chunkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI * 2 * k) / 6;
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (k % 2) * 0.1), chunkMat);
      chunk.scale.set(1.3, 0.55, 1.1);
      chunk.position.set(Math.cos(ang) * 1.05, 0.06, Math.sin(ang) * 1.15);
      chunk.rotation.set(k * 0.6, k * 0.9, k * 0.4);
      craterRim.add(chunk);
    }
    craterRim.visible = false;
    group.add(craterRim);

    scene.add(group);
    terrainSegments.push({
      index: i,
      worldX: wx,
      xMin: fromWorldX(wx - SEG_W * 0.5),
      xMax: fromWorldX(wx + SEG_W * 0.5),
      hp: 100,
      maxHp: 100,
      state: 'intact',
      group,
      slab,
      slabMat,
      pipe,
      crackMesh,
      craterRim,
      steamTimer: 0
    });
  }

  // =========================================================================
  // 4. 5 Destructible Liuhe Night Market Stalls
  // =========================================================================
  const STALL_SPECS = [
    { name: '鄭老牌木瓜牛奶', sub: 'PAPAYA MILK', wx: -8.2, awning: 0xf97316, bg: '#7c2d12', bd: '#fb923c', dropProp: 'papaya' },
    { name: '炭烤胡椒餅', sub: 'CHARCOAL BUNS', wx: -4.1, awning: 0xef4444, bg: '#7f1d1d', bd: '#fca5a5', dropProp: 'snack' },
    { name: '六合海鮮蚵仔煎', sub: 'SEAFOOD & WOK', wx: 0.0, awning: 0x06b6d4, bg: '#164e63', bd: '#67e8f9', dropProp: 'wok' },
    { name: '阿明鹽酥雞', sub: 'CRISPY CHICKEN', wx: 4.1, awning: 0xeab308, bg: '#713f12', bd: '#fde047', dropProp: 'gas' },
    { name: '夜市彈珠台', sub: 'PINBALL ARCADE', wx: 8.2, awning: 0xec4899, bg: '#831843', bd: '#f9a8d4', dropProp: 'signshield' }
  ];

  const stalls = STALL_SPECS.map((sp, idx) => {
    const root = new THREE.Group();
    root.position.set(sp.wx, 0, -4.3);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.4 });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
    const awningMat = new THREE.MeshStandardMaterial({ color: sp.awning, roughness: 0.5 });

    // Counter base
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.35, 1.45), counterMat);
    counter.position.set(0, 0.68, 0);
    root.add(counter);

    // 4 steel canopy poles
    for (const [px, pz] of [[-1.55, -0.65], [1.55, -0.65], [-1.55, 0.65], [1.55, 0.65]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), frameMat);
      pole.position.set(px, 1.6, pz);
      root.add(pole);
    }

    // Sloped Awning roof
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 2.0), awningMat);
    awning.position.set(0, 3.25, 0.08);
    awning.rotation.x = 0.2;
    root.add(awning);

    // Glowing stall signboard
    const sTex = makeSignTexture(sp.name, sp.sub, sp.bg, sp.bd, '#ffffff');
    const signMat = new THREE.MeshStandardMaterial({
      map: sTex,
      emissive: 0xffffff,
      emissiveMap: sTex,
      emissiveIntensity: 0.85,
      roughness: 0.25
    });
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.92, 0.22), signMat);
    signMesh.position.set(0, 3.88, 0.45);
    root.add(signMesh);

    // Decorative wares on counter
    const wares = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const item = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.14, 0.36, 10),
        new THREE.MeshStandardMaterial({ color: k === 1 ? 0xfef08a : sp.awning, roughness: 0.4 })
      );
      item.position.set(-0.9 + k * 0.9, 1.54, 0.15);
      wares.add(item);
    }
    root.add(wares);

    scene.add(root);
    return {
      index: idx,
      name: sp.name,
      worldX: sp.wx,
      gameX: fromWorldX(sp.wx),
      dropProp: sp.dropProp,
      hp: 120,
      maxHp: 120,
      state: 'intact',
      shakeTimer: 0,
      root,
      awning,
      signMesh,
      signMat,
      wares
    };
  });

  // =========================================================================
  // 5. 2D Fighters Mounted Inside 3D Space
  // =========================================================================
  const signShieldTex = makeSignTexture('夜市特賣', '特製防爆盾', '#083344', '#22d3ee', '#ecfeff');

  function makeFighter3D(spriteRenderer) {
    const group = new THREE.Group();

    const tex = new THREE.CanvasTexture(spriteRenderer.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    // 240x200 aspect -> 4.45 x 3.71; feet anchor at y=188 (12px above bottom) -> plane center y=1.64
    const planeMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.45, 3.71), planeMat);
    plane.position.set(0, 1.64, 0);
    group.add(plane);

    // Ground contact shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050814,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.15, 0.38, 1);
    shadow.position.set(0, 0.03, 0);
    group.add(shadow);

    // Super aura ring on ground
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.38, 28), auraMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.set(0, 0.04, 0);
    auraRing.visible = false;
    group.add(auraRing);

    // Guard Shield 3D Mesh (cyan holographic barrier)
    const guardMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const guardMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.7, 6, 1, true, -Math.PI * 0.45, Math.PI * 0.9), guardMat);
    guardMesh.position.set(0, 1.4, 0.1);
    guardMesh.visible = false;
    group.add(guardMesh);

    // Held Prop Attachment Slot
    const heldSlot = new THREE.Group();
    heldSlot.position.set(0.95, 1.28, 0.28);
    group.add(heldSlot);

    scene.add(group);
    return {
      group,
      tex,
      plane,
      shadow,
      auraRing,
      auraMat,
      guardMesh,
      heldSlot,
      heldKind: null
    };
  }

  // =========================================================================
  // 6. Dynamic Pools: Props, Projectiles, Debris, Fireballs, Shock Rings
  // =========================================================================
  const propMeshes = new Map();
  const projMeshes = new Map();
  const debrisList = [];
  const fireballs = [];
  const shockRings = [];

  // Cached projectile textures
  const projTexCache = {
    fortune: makeBadgeBillboardTexture('發大財!', '#b45309', '#fef08a', '#fef08a'),
    tariff: makeBadgeBillboardTexture('關稅+100%', '#854d0e', '#fde047', '#fef9c3'),
    speech: makeBadgeBillboardTexture('太離譜了!', '#ffffff', '#7c3aed', '#6d28d9'),
    sop: makeBadgeBillboardTexture('SOP筆記', '#f8fafc', '#334155', '#0f172a')
  };

  function makeProjectileMesh(pr) {
    const g = new THREE.Group();
    const s = pr.isSuper ? 1.45 : 1.0;

    if (pr.style === 'rocket') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.0, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
      body.rotation.z = Math.PI / 2;
      g.add(body);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.34, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 }));
      stripe.rotation.z = Math.PI / 2;
      g.add(stripe);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.4 }));
      nose.rotation.z = -Math.PI / 2;
      nose.position.x = 0.72;
      g.add(nose);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      flame.rotation.z = Math.PI / 2;
      flame.position.x = -0.8;
      g.add(flame);
    } else if (pr.style === 'saber') {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.14, 10, 20, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({ color: 0xf472b6 })
      );
      arc.rotation.z = -Math.PI * 0.45;
      g.add(arc);
    } else if (pr.style === 'sonic') {
      for (let k = 0; k < 2; k++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.45 + k * 0.25, 0.08, 8, 22),
          new THREE.MeshBasicMaterial({ color: k === 0 ? 0x60a5fa : 0xe0f2fe })
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.x = (k - 0.5) * 0.32;
        g.add(ring);
      }
    } else if (pr.style === 'shield') {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 0.14, 6),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9 })
      );
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
    } else if (pr.style === 'wind') {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 1.35, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x4ade80, wireframe: true })
      );
      cone.rotation.z = -Math.PI / 2;
      g.add(cone);
    } else if (projTexCache[pr.style]) {
      const tex = projTexCache[pr.style];
      const sprite = new THREE.Mesh(
        new THREE.PlaneGeometry(1.85, 0.92),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false })
      );
      g.add(sprite);
    } else {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 20), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
      g.add(ring);
    }

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 10, 8),
      new THREE.MeshBasicMaterial({ color: pr.color, transparent: true, opacity: 0.28, depthWrite: false })
    );
    g.add(glow);
    g.scale.setScalar(s);
    return g;
  }

  function spawnDebris(wx, wy, wz, colorHex, count = 10, kind = 'wood') {
    for (let i = 0; i < count; i++) {
      let geo;
      if (kind === 'cloth') {
        geo = new THREE.PlaneGeometry(0.32 + Math.random() * 0.22, 0.22 + Math.random() * 0.18);
      } else if (kind === 'asphalt' || kind === 'metal') {
        geo = new THREE.DodecahedronGeometry(0.14 + Math.random() * 0.16);
      } else {
        geo = new THREE.BoxGeometry(0.18 + Math.random() * 0.26, 0.08 + Math.random() * 0.14, 0.14 + Math.random() * 0.18);
      }
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: kind === 'metal' ? 0.3 : 0.75,
        metalness: kind === 'metal' ? 0.7 : 0.1,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx + (Math.random() - 0.5) * 0.7, Math.max(0.2, wy + Math.random() * 0.6), wz + (Math.random() - 0.5) * 0.7);
      scene.add(mesh);

      const speedMult = kind === 'cloth' ? 0.75 : 1.15;
      debrisList.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * 8.5 * speedMult,
        vy: (3.2 + Math.random() * 6.5) * speedMult,
        vz: (Math.random() - 0.5) * 5.0,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        gravity: kind === 'cloth' ? 8.5 : 21.0,
        life: kind === 'cloth' ? 1.55 : 1.3,
        maxLife: kind === 'cloth' ? 1.55 : 1.3
      });
    }
  }

  function spawnSteamPuff(wx, wz) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26 + Math.random() * 0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.42, depthWrite: false })
    );
    mesh.position.set(wx + (Math.random() - 0.5) * 1.4, 0.08, wz + (Math.random() - 0.5) * 1.2);
    scene.add(mesh);
    debrisList.push({
      mesh,
      mat: mesh.material,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 1.6 + Math.random() * 1.1,
      vz: (Math.random() - 0.5) * 0.5,
      rx: 0, ry: 0, rz: 0,
      gravity: -0.4,
      life: 0.9,
      maxLife: 0.9,
      isSteam: true
    });
  }

  function spawnExplosion3D(gameX, gameY) {
    const wx = toWorldX(gameX);
    const wy = Math.max(0.5, toWorldY(gameY));

    const flash = new THREE.PointLight(0xff7b00, 10, 18, 1.4);
    flash.position.set(wx, wy + 0.8, 0.8);
    scene.add(flash);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 })
    );
    core.position.set(wx, wy, 0.2);
    scene.add(core);

    const outer = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 })
    );
    outer.position.set(wx, wy, 0.2);
    scene.add(outer);

    fireballs.push({ core, outer, flash, life: 0.45, maxLife: 0.45 });
    spawnDebris(wx, wy, 0.2, 0xf97316, 14, 'metal');
    spawnDebris(wx, wy, 0.2, 0x334155, 10, 'asphalt');
  }

  function spawnShockRing3D(gameX, gameY, colorHex = 0x22d3ee, maxRadius = 2.8) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.set(toWorldX(gameX), Math.max(0.3, toWorldY(gameY)), 0.35);
    scene.add(ring);
    shockRings.push({ mesh: ring, maxRadius, life: 0.35, maxLife: 0.35 });
  }

  // Fighter 3D slots initialized lazily when first synced
  let f3dP1 = null;
  let f3dCpu = null;

  function syncFighterSlot(slot, fighter) {
    if (!fighter) {
      slot.group.visible = false;
      return;
    }
    slot.group.visible = true;
    slot.tex.needsUpdate = true;

    const wx = toWorldX(fighter.x);
    const dip = getTerrainDipAt(fighter.x);
    const wy = toWorldY(fighter.y) - (fighter.y >= GROUND_Y - 2 ? dip : 0);

    slot.group.position.set(wx, wy, fighter.isPlayer ? 0.08 : 0.0);
    slot.plane.scale.x = fighter.facing;

    // Ground shadow stays near street level
    const hOff = Math.max(0, toWorldY(fighter.y));
    const shScale = Math.max(0.45, 1 - hOff / 8);
    slot.shadow.position.y = Math.max(-wy + 0.03, -hOff + 0.03);
    slot.shadow.scale.set(1.15 * shScale, 0.38 * shScale, 1);

    // Super aura ground ring
    slot.auraRing.visible = fighter.sp >= 100 || fighter.state === 'super';
    if (slot.auraRing.visible) {
      slot.auraRing.position.y = slot.shadow.position.y + 0.01;
      slot.auraRing.rotation.z += 0.04;
    }

    // Guard shield
    slot.guardMesh.visible = fighter.state === 'block';
    if (slot.guardMesh.visible) {
      slot.guardMesh.rotation.y = fighter.facing > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      slot.guardMesh.material.color.setHex(
        fighter.heldProp && fighter.heldProp.kind === 'signshield'
          ? 0x22d3ee
          : fighter.spec.id === 'shield'
          ? 0x06b6d4
          : 0x38bdf8
      );
    }

    // Held prop visual
    const heldKind = fighter.heldProp ? fighter.heldProp.kind : null;
    if (slot.heldKind !== heldKind) {
      while (slot.heldSlot.children.length > 0) {
        slot.heldSlot.remove(slot.heldSlot.children[0]);
      }
      slot.heldKind = heldKind;
      if (heldKind) {
        const m = buildPropMesh(heldKind, signShieldTex);
        m.scale.setScalar(0.75);
        slot.heldSlot.add(m);
      }
    }
    if (heldKind) {
      const swingBoost = (fighter.state === 'light' || fighter.state === 'heavy') ? 0.55 : 0;
      slot.heldSlot.position.set(fighter.facing * (0.9 + swingBoost), heldKind === 'signshield' ? 0.85 : 1.08, 0.28);
      slot.heldSlot.rotation.z = fighter.facing * ((fighter.state === 'light' || fighter.state === 'heavy') ? -1.15 : 0.15);
    }
  }

  function getTerrainSegmentIndex(gameX) {
    const wx = toWorldX(gameX);
    const idx = Math.floor((wx + 11.55) / SEG_W);
    return Math.max(0, Math.min(TERRAIN_COUNT - 1, idx));
  }

  function getTerrainDipAt(gameX) {
    const seg = terrainSegments[getTerrainSegmentIndex(gameX)];
    if (!seg) return 0;
    if (seg.state === 'collapsed') return 0.24;
    if (seg.state === 'cracked') return 0.05;
    return 0;
  }

  function getTerrainStateAt(gameX) {
    const seg = terrainSegments[getTerrainSegmentIndex(gameX)];
    return seg ? seg.state : 'intact';
  }

  function damageTerrain(gameX, amount) {
    const seg = terrainSegments[getTerrainSegmentIndex(gameX)];
    if (!seg || seg.state === 'collapsed') return null;

    const prevState = seg.state;
    seg.hp = Math.max(0, seg.hp - amount);

    if (seg.hp <= 0) {
      seg.state = 'collapsed';
      seg.slab.position.y = -0.42;
      seg.slab.rotation.z = (seg.index % 2 === 0 ? 1 : -1) * 0.07;
      seg.slab.rotation.x = 0.05;
      seg.crackMesh.visible = true;
      seg.craterRim.visible = true;
      seg.pipe.visible = true;
      spawnDebris(seg.worldX, 0.15, 0, 0x334155, 14, 'asphalt');
      spawnSteamPuff(seg.worldX, 0.3);
      return { changed: prevState !== 'collapsed', state: 'collapsed', index: seg.index, gameX: fromWorldX(seg.worldX), label: '地形崩塌！' };
    }

    if (seg.hp <= 55 && prevState === 'intact') {
      seg.state = 'cracked';
      seg.slab.position.y = -0.27;
      seg.crackMesh.visible = true;
      spawnDebris(seg.worldX, 0.12, 0, 0x475569, 8, 'asphalt');
      return { changed: true, state: 'cracked', index: seg.index, gameX: fromWorldX(seg.worldX), label: '路面龜裂！' };
    }

    spawnDebris(seg.worldX, 0.1, 0, 0x475569, 4, 'asphalt');
    return null;
  }

  function damageStallsNear(gameX, radius, amount) {
    const events = [];
    for (const st of stalls) {
      if (st.state === 'wrecked') continue;
      if (Math.abs(st.gameX - gameX) <= radius) {
        const prev = st.state;
        st.hp = Math.max(0, st.hp - amount);
        st.shakeTimer = 0.28;
        spawnDebris(st.worldX, 1.8, -3.7, 0xb45309, 6, 'wood');

        if (st.hp <= 0) {
          st.state = 'wrecked';
          st.awning.position.y = 1.65;
          st.awning.rotation.z = (st.index % 2 === 0 ? 1 : -1) * 0.24;
          st.awning.rotation.x = 0.45;
          st.signMesh.position.y = 1.25;
          st.signMesh.rotation.z = (st.index % 2 === 0 ? -1 : 1) * 0.32;
          st.signMat.emissiveIntensity = 0.08;
          st.wares.visible = false;
          spawnDebris(st.worldX, 2.2, -3.6, 0xd97706, 18, 'wood');
          spawnDebris(st.worldX, 2.5, -3.5, 0xfef08a, 8, 'metal');
          events.push({ collapsed: true, index: st.index, name: st.name, dropProp: st.dropProp, gameX: st.gameX });
        } else if (st.hp <= 60 && prev === 'intact') {
          st.state = 'damaged';
          st.signMesh.rotation.z = (st.index % 2 === 0 ? 1 : -1) * 0.16;
          st.signMat.emissiveIntensity = 0.45;
          st.awning.rotation.z = 0.08;
          events.push({ damaged: true, index: st.index, name: st.name, gameX: st.gameX });
        }
      }
    }
    return events;
  }

  function knockLanternsNear(gameX, radius) {
    const wx = toWorldX(gameX);
    for (const l of lanterns) {
      if (!l.broken && Math.abs(l.baseX - wx) <= radius / WORLD_SCALE) {
        l.broken = true;
        l.vx = (Math.random() - 0.5) * 4;
        l.vy = -1.5;
        l.vz = (Math.random() - 0.5) * 2;
        l.rotSpeed = (Math.random() - 0.5) * 10;
      }
    }
  }

  function resetDestruction() {
    for (const seg of terrainSegments) {
      seg.hp = seg.maxHp;
      seg.state = 'intact';
      seg.slab.position.y = -0.22;
      seg.slab.rotation.set(0, 0, 0);
      seg.crackMesh.visible = false;
      seg.craterRim.visible = false;
      seg.pipe.visible = false;
      seg.steamTimer = 0;
    }
    for (const st of stalls) {
      st.hp = st.maxHp;
      st.state = 'intact';
      st.shakeTimer = 0;
      st.root.position.set(st.worldX, 0, -4.3);
      st.awning.position.set(0, 3.25, 0.08);
      st.awning.rotation.set(0.2, 0, 0);
      st.signMesh.position.set(0, 3.88, 0.45);
      st.signMesh.rotation.set(0, 0, 0);
      st.signMat.emissiveIntensity = 0.85;
      st.wares.visible = true;
    }
    for (const l of lanterns) {
      l.broken = false;
      l.mesh.visible = true;
      l.mesh.position.set(l.baseX, l.baseY, l.baseZ);
      l.mesh.rotation.set(0, 0, 0);
    }
  }

  function syncProps(props, nowSec) {
    const activeIds = new Set();
    for (const pr of props) {
      activeIds.add(pr.id);
      let entry = propMeshes.get(pr.id);
      if (!entry) {
        const root = new THREE.Group();
        const mesh = buildPropMesh(pr.kind, signShieldTex);
        root.add(mesh);

        const def = PROP_DEFS[pr.kind];
        const ringMat = new THREE.MeshBasicMaterial({
          color: def ? def.ringColor : '#fde047',
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 22), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        root.add(ring);

        scene.add(root);
        entry = { root, mesh, ring };
        propMeshes.set(pr.id, entry);
      }

      const wx = toWorldX(pr.x);
      const dip = pr.state === 'ground' ? getTerrainDipAt(pr.x) : 0;
      const wy = toWorldY(pr.y) - dip;
      entry.root.position.set(wx, wy, 0.2);

      if (pr.state === 'ground') {
        entry.ring.visible = true;
        const pulse = 1 + Math.sin(nowSec * 6 + pr.id) * 0.1;
        entry.ring.scale.setScalar(pulse);
        entry.mesh.rotation.y = nowSec * 1.4 + pr.id;
        entry.mesh.rotation.z = 0;
        entry.mesh.position.y = pr.kind === 'papaya' || pr.kind === 'snack' ? Math.sin(nowSec * 4 + pr.id) * 0.08 : 0;
      } else {
        entry.ring.visible = false;
        entry.mesh.rotation.z = pr.rot || 0;
        entry.mesh.position.y = 0;
      }
    }

    for (const [id, entry] of propMeshes.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(entry.root);
        propMeshes.delete(id);
      }
    }
  }

  function syncProjectiles(projectiles, nowSec) {
    const activeIds = new Set();
    for (const pr of projectiles) {
      activeIds.add(pr.id);
      let mesh = projMeshes.get(pr.id);
      if (!mesh) {
        mesh = makeProjectileMesh(pr);
        scene.add(mesh);
        projMeshes.set(pr.id, mesh);
      }
      mesh.position.set(toWorldX(pr.x), toWorldY(pr.y), 0.24);
      const dir = Math.sign(pr.vx) || 1;
      if (pr.style === 'rocket' || pr.style === 'saber' || pr.style === 'sonic' || pr.style === 'wind') {
        mesh.scale.x = (pr.isSuper ? 1.45 : 1.0) * dir;
      }
      if (pr.style === 'shield' || pr.style === 'aura') {
        mesh.rotation.z = nowSec * 10;
      }
    }
    for (const [id, mesh] of projMeshes.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(mesh);
        projMeshes.delete(id);
      }
    }
  }

  function updateAndRender(game, p1Renderer, cpuRenderer, dt, nowSec) {
    // Lazy-init fighter 3D slots once renderers exist
    if (!f3dP1 && p1Renderer) f3dP1 = makeFighter3D(p1Renderer);
    if (!f3dCpu && cpuRenderer) f3dCpu = makeFighter3D(cpuRenderer);

    if (f3dP1) syncFighterSlot(f3dP1, game.p1);
    if (f3dCpu) syncFighterSlot(f3dCpu, game.cpu);

    syncProps(game.props || [], nowSec);
    syncProjectiles(game.projectiles || [], nowSec);

    // Animate lanterns
    for (const l of lanterns) {
      if (!l.broken) {
        l.mesh.rotation.z = Math.sin(nowSec * 2.2 + l.phase) * 0.08;
      } else if (l.mesh.visible) {
        l.vy -= 18 * dt;
        l.mesh.position.x += l.vx * dt;
        l.mesh.position.y += l.vy * dt;
        l.mesh.position.z += l.vz * dt;
        l.mesh.rotation.z += l.rotSpeed * dt;
        if (l.mesh.position.y <= 0.1) {
          l.mesh.visible = false;
          spawnDebris(l.mesh.position.x, 0.25, l.mesh.position.z, 0xef4444, 7, 'plastic');
        }
      }
    }

    // Stall hit jiggle & collapsed steam
    for (const st of stalls) {
      if (st.shakeTimer > 0) {
        st.shakeTimer -= dt;
        st.root.position.x = st.worldX + Math.sin(nowSec * 65) * 0.14;
      } else {
        st.root.position.x = st.worldX;
      }
    }

    // Collapsed terrain underground steam puffs
    for (const seg of terrainSegments) {
      if (seg.state === 'collapsed') {
        seg.steamTimer -= dt;
        if (seg.steamTimer <= 0) {
          seg.steamTimer = 0.28 + Math.random() * 0.25;
          spawnSteamPuff(seg.worldX, (Math.random() - 0.5) * 0.8);
        }
      }
    }

    // Update 3D debris
    for (let i = debrisList.length - 1; i >= 0; i--) {
      const d = debrisList[i];
      d.life -= dt;
      if (d.life <= 0) {
        scene.remove(d.mesh);
        debrisList.splice(i, 1);
        continue;
      }
      d.vy -= d.gravity * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (!d.isSteam && d.mesh.position.y < 0.08) {
        d.mesh.position.y = 0.08;
        d.vy = Math.abs(d.vy) * 0.38;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      d.mat.opacity = Math.min(1, (d.life / d.maxLife) * (d.isSteam ? 0.5 : 1.5));
      if (d.isSteam) {
        d.mesh.scale.addScalar(dt * 1.4);
      }
    }

    // Update fireballs
    for (let i = fireballs.length - 1; i >= 0; i--) {
      const fb = fireballs[i];
      fb.life -= dt;
      const p = 1 - Math.max(0, fb.life / fb.maxLife);
      fb.core.scale.setScalar(1 + p * 3.4);
      fb.outer.scale.setScalar(1 + p * 4.6);
      fb.core.material.opacity = Math.max(0, 1 - p * 1.1);
      fb.outer.material.opacity = Math.max(0, 0.75 - p * 0.85);
      fb.flash.intensity = Math.max(0, (1 - p) * 10);
      if (fb.life <= 0) {
        scene.remove(fb.core);
        scene.remove(fb.outer);
        scene.remove(fb.flash);
        fireballs.splice(i, 1);
      }
    }

    // Update shock rings
    for (let i = shockRings.length - 1; i >= 0; i--) {
      const sr = shockRings[i];
      sr.life -= dt;
      const p = 1 - Math.max(0, sr.life / sr.maxLife);
      sr.mesh.scale.setScalar(1 + p * sr.maxRadius);
      sr.mesh.material.opacity = Math.max(0, 1 - p);
      if (sr.life <= 0) {
        scene.remove(sr.mesh);
        shockRings.splice(i, 1);
      }
    }

    // Subtle neon pulse
    archGlow.intensity = 3.0 + Math.sin(nowSec * 3.2) * 0.4;
    marketLights.forEach((l, idx) => {
      l.intensity = 1.9 + Math.sin(nowSec * 4 + idx * 2.1) * 0.35;
    });

    // Dynamic Tracking Camera
    let targetX = 0;
    let targetZ = 15.6;
    if (game.p1 && game.cpu) {
      const midX = toWorldX((game.p1.x + game.cpu.x) * 0.5);
      targetX = Math.max(-4.1, Math.min(4.1, midX * 0.72));
      const dist = Math.abs(game.p1.x - game.cpu.x);
      targetZ = Math.max(13.8, Math.min(17.6, 13.6 + (dist / W) * 4.8));
      if (game.cutIn) targetZ -= 1.3;
    }

    camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 6);
    camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 5);

    const shakeAmp = (game.shake || 0) * 0.032;
    const sx = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;
    const sy = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;
    camera.position.y = 3.9 + sy;
    camera.position.x += sx;
    camera.lookAt(camera.position.x * 0.85, 2.15 + sy * 0.5, -1.6);
    camera.updateMatrixWorld();

    renderer.render(scene, camera);
  }

  function projectToScreen(gameX, gameY, worldZ = 0) {
    const v = new THREE.Vector3(toWorldX(gameX), toWorldY(gameY), worldZ);
    v.project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * W,
      y: (-v.y * 0.5 + 0.5) * H,
      visible: v.z < 1
    };
  }

  return {
    updateAndRender,
    projectToScreen,
    damageTerrain,
    getTerrainDipAt,
    getTerrainStateAt,
    damageStallsNear,
    knockLanternsNear,
    resetDestruction,
    spawnDebris: (gameX, gameY, colorHex, count, kind) =>
      spawnDebris(toWorldX(gameX), Math.max(0.2, toWorldY(gameY)), 0.15, colorHex, count, kind),
    spawnExplosion3D,
    spawnShockRing3D,
    getTerrainSummary: () => terrainSegments.map(s => ({ i: s.index, state: s.state, hp: s.hp })),
    getStallSummary: () => stalls.map(s => ({ i: s.index, name: s.name, state: s.state, hp: s.hp }))
  };
}
