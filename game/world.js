// Golden-Hour v2 Coral Keys Archipelago World Builder.
// Features sunset-lit coastal headland with lighthouse, paved Runway 09, dense palms,
// terracotta village, open golden sun-path ocean vista, sculpted coral-gold clouds,
// sailing yachts with dynamic wakes, close soaring seagulls, anchored gate buoys,
// 24k metallic golden gate rings, and spiraling thermal updraft columns.

import {
  MeshBuilder,
  clamp,
  createRng,
  fbm2,
  lerp,
  m4FromBasis,
  m4Identity,
  m4Mul,
  m4RotateY,
  m4Scale,
  m4Translate,
  smoothstep,
  v3Add,
  v3Cross,
  v3Norm,
  v3Scale,
  v3Sub,
} from './math.js';

// Coastal Runway 09 perched along the sunny headland terrace beside the lighthouse & village.
export const RUNWAY = {
  start: [148, 8.2, -96],
  end: [368, 8.2, -198],
  width: 24,
  length: 0,
  dir: [0, 0, 0],
  right: [0, 0, 0],
  headingRad: 0,
  center: [0, 0, 0],
};
{
  const delta = v3Sub(RUNWAY.end, RUNWAY.start);
  RUNWAY.length = Math.hypot(delta[0], delta[2]);
  RUNWAY.dir = [delta[0] / RUNWAY.length, 0, delta[2] / RUNWAY.length];
  RUNWAY.right = [-RUNWAY.dir[2], 0, RUNWAY.dir[0]];
  RUNWAY.headingRad = Math.atan2(RUNWAY.dir[0], -RUNWAY.dir[2]);
  RUNWAY.center = [
    (RUNWAY.start[0] + RUNWAY.end[0]) * 0.5,
    RUNWAY.start[1],
    (RUNWAY.start[2] + RUNWAY.end[2]) * 0.5,
  ];
}

export function runwayLocalCoords(x, z) {
  const dx = x - RUNWAY.start[0];
  const dz = z - RUNWAY.start[2];
  const along = dx * RUNWAY.dir[0] + dz * RUNWAY.dir[2];
  const across = dx * RUNWAY.right[0] + dz * RUNWAY.right[2];
  return { along, across };
}

// Archipelago island lobes — leaves a wide open sea channel toward the Northeast low sunset sun
// so the blazing golden sun-path reflection shimmers cleanly across the bay!
const ISLAND_LOBES = [
  // Right foreground headland: Lighthouse, coastal palms, Runway 09 shelf, terracotta village
  { x: 118, z: -42, rx: 62, rz: 54, h: 17, rocky: 0.65 },   // Lighthouse promontory
  { x: 228, z: -8, rx: 145, rz: 122, h: 36, rocky: 0.25 },  // Coastal village hillside
  { x: 285, z: -152, rx: 165, rz: 138, h: 42, rocky: 0.2 }, // Runway shelf headland
  { x: 420, z: -210, rx: 195, rz: 175, h: 126, rocky: 0.5 },// Far-right sunset ridge
  // Distant low volcanic silhouette near horizon saddle (lets low sun gleam over the ridge!)
  { x: 340, z: -560, rx: 185, rz: 130, h: 52, rocky: 0.45 },
  { x: 155, z: -680, rx: 210, rz: 135, h: 42, rocky: 0.35 },
  // Left/Northwest emerald lagoon peaks flanking the bay
  { x: -240, z: -480, rx: 210, rz: 165, h: 118, rocky: 0.48 },
  { x: -310, z: -165, rx: 155, rz: 126, h: 68, rocky: 0.25 },
  { x: -380, z: 30, rx: 135, rz: 110, h: 44, rocky: 0.2 },
  // Foreground south-right sandy palm key
  { x: 245, z: 205, rx: 118, rz: 92, h: 34, rocky: 0.15 },
];

const SANDBARS = [
  { x: 35, z: -10, r: 58 },
  { x: -65, z: -115, r: 72 },
  { x: 64, z: -158, r: 62 },
  { x: -18, z: 48, r: 54 },
];

export function getTerrainHeight(x, z) {
  let h = -22;
  const nLarge = fbm2(x * 0.0044 + 7.1, z * 0.0044 - 3.4, 4);
  const nDetail = fbm2(x * 0.017 - 1.7, z * 0.017 + 4.9, 3);
  const ridge = Math.abs(fbm2(x * 0.0078 + 2.2, z * 0.0078 + 9.1, 3) - 0.5) * 2;

  for (let i = 0; i < ISLAND_LOBES.length; i++) {
    const l = ISLAND_LOBES[i];
    const dx = (x - l.x) / l.rx;
    const dz = (z - l.z) / l.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 2.3) continue;
    const falloff = Math.exp(-d2 * 1.95);
    const peakShape = Math.pow(falloff, 0.85) * l.h * (0.72 + nLarge * 0.50 + (1 - ridge) * 0.24 * l.rocky);
    const localH = -16 + peakShape + (nDetail - 0.5) * 6.5 * falloff;
    if (localH > h) h = localH;
  }

  for (let i = 0; i < SANDBARS.length; i++) {
    const s = SANDBARS[i];
    const d = Math.hypot(x - s.x, z - s.z) / s.r;
    if (d < 1.5) {
      const shoal = -1.6 - d * d * 4.5 + (nDetail - 0.5) * 1.1;
      if (shoal > h) h = shoal;
    }
  }

  // Grade coastal shelf for Runway 09
  const rw = runwayLocalCoords(x, z);
  const alongPad = Math.max(0, -rw.along - 16, rw.along - RUNWAY.length - 16);
  const acrossPad = Math.max(0, Math.abs(rw.across) - 20);
  const rwDist = Math.hypot(alongPad, acrossPad);
  if (rwDist < 54) {
    h = lerp(h, RUNWAY.start[1] - 0.35, smoothstep(54, 8, rwDist));
  }

  // Grade headland terrace for Lighthouse
  const lhDist = Math.hypot(x - 108, z - (-44));
  if (lhDist < 22) {
    h = lerp(h, 11.4, smoothstep(22, 8, lhDist));
  }

  return h;
}

export function getWaterDepthFactor(x, z) {
  return clamp((-getTerrainHeight(x, z)) / 18, 0, 1);
}

function buildTerrainMesh() {
  const mb = new MeshBuilder();
  const minX = -680, maxX = 680;
  const minZ = -820, maxZ = 460;
  const step = 12;
  const cols = Math.floor((maxX - minX) / step);
  const rows = Math.floor((maxZ - minZ) / step);

  const heights = new Float32Array((cols + 1) * (rows + 1));
  for (let r = 0; r <= rows; r++) {
    const z = minZ + r * step;
    for (let c = 0; c <= cols; c++) {
      heights[r * (cols + 1) + c] = getTerrainHeight(minX + c * step, z);
    }
  }
  const getH = (c, r) => heights[r * (cols + 1) + c];

  const colorTri = (a, b, c) => {
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const cz = (a[2] + b[2] + c[2]) / 3;
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    const slope = 1 - clamp(n[1], 0, 1);
    const tone = fbm2(cx * 0.024, cz * 0.024, 2);

    if (cy < 2.6) {
      return [lerp(0.86, 0.96, tone), lerp(0.74, 0.84, tone), lerp(0.50, 0.62, tone)];
    }
    if (slope > 0.42 && cy < 46) {
      return [lerp(0.38, 0.50, tone), lerp(0.32, 0.42, tone), lerp(0.28, 0.36, tone)];
    }
    if (cy > 56) {
      const t = clamp((cy - 56) / 85, 0, 1);
      return [
        lerp(0.18, 0.34, tone) * (1 - t * 0.14),
        lerp(0.46, 0.64, tone) * (1 - t * 0.10),
        lerp(0.16, 0.25, tone) + t * 0.04,
      ];
    }
    // Warm sunlit golden-hour tropical meadow greens
    return [
      lerp(0.26, 0.46, tone),
      lerp(0.54, 0.72, tone),
      lerp(0.14, 0.24, tone),
    ];
  };

  for (let r = 0; r < rows; r++) {
    const z0 = minZ + r * step, z1 = z0 + step;
    for (let c = 0; c < cols; c++) {
      const x0 = minX + c * step, x1 = x0 + step;
      const h00 = getH(c, r), h10 = getH(c + 1, r), h01 = getH(c, r + 1), h11 = getH(c + 1, r + 1);
      if (h00 < -4.5 && h10 < -4.5 && h01 < -4.5 && h11 < -4.5) continue;
      const p00 = [x0, h00, z0], p10 = [x1, h10, z0], p01 = [x0, h01, z1], p11 = [x1, h11, z1];
      if ((r + c) % 2 === 0) {
        mb.addTri(p00, p01, p10, colorTri(p00, p01, p10), 0.76, 0);
        mb.addTri(p10, p01, p11, colorTri(p10, p01, p11), 0.76, 0);
      } else {
        mb.addTri(p00, p01, p11, colorTri(p00, p01, p11), 0.76, 0);
        mb.addTri(p00, p11, p10, colorTri(p00, p11, p10), 0.76, 0);
      }
    }
  }
  return mb.build();
}

function buildOceanMesh() {
  const verts = [];
  const indices = [];
  const half = 2200;
  const segs = 140;
  const mapCoord = (u) => {
    const s = u * 2 - 1;
    return Math.sign(s) * Math.pow(Math.abs(s), 1.48) * half;
  };
  for (let r = 0; r <= segs; r++) {
    const z = mapCoord(r / segs);
    for (let c = 0; c <= segs; c++) {
      const x = mapCoord(c / segs);
      verts.push(x, 0, z, getWaterDepthFactor(x, z));
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < segs; r++) {
    for (let c = 0; c < segs; c++) {
      const a = r * stride + c, b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint32Array(indices) };
}

function buildRunwayAndAirportMesh() {
  const mb = new MeshBuilder();
  const y = RUNWAY.start[1];
  const pt = (along, across, dy = 0) => [
    RUNWAY.start[0] + RUNWAY.dir[0] * along + RUNWAY.right[0] * across,
    y + dy,
    RUNWAY.start[2] + RUNWAY.dir[2] * along + RUNWAY.right[2] * across,
  ];
  const addFlat = (a0, a1, c0, c1, dy, col, rough = 0.68, metal = 0.02) => {
    mb.addQuad(pt(a0, c0, dy), pt(a0, c1, dy), pt(a1, c1, dy), pt(a1, c0, dy), col, rough, metal);
  };

  addFlat(-10, RUNWAY.length + 10, -17, 17, -0.05, [0.64, 0.58, 0.48], 0.88, 0);
  addFlat(0, RUNWAY.length, -12, 12, 0.14, [0.22, 0.25, 0.30], 0.62, 0.05);

  const white = [0.97, 0.96, 0.94];
  for (const side of [-10.8, 10.8]) {
    addFlat(2, RUNWAY.length - 2, side - 0.42, side + 0.42, 0.22, white, 0.48, 0);
  }
  for (const baseAlong of [4, RUNWAY.length - 17]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const ac = i * 2.65;
      addFlat(baseAlong, baseAlong + 12.5, ac - 0.78, ac + 0.78, 0.24, white, 0.45, 0);
    }
  }
  for (let a = 24; a < RUNWAY.length - 26; a += 18) {
    addFlat(a, a + 10.0, -0.55, 0.55, 0.24, white, 0.45, 0);
  }
  for (const a of [34, RUNWAY.length - 44]) {
    for (const s of [-5.4, 5.4]) {
      addFlat(a, a + 13, s - 1.2, s + 1.2, 0.24, white, 0.45, 0);
    }
  }

  // Warm glowing golden-hour runway edge marker lamps
  for (let a = 4; a <= RUNWAY.length - 4; a += 22) {
    for (const s of [-12.6, 12.6]) {
      const p = pt(a, s, 0.4);
      mb.addBox(p[0], p[1] - 0.15, p[2], 0.55, 0.7, 0.55, [0.2, 0.24, 0.28], 0.5, 0.3);
      mb.addSphere(p[0], p[1] + 0.38, p[2], 0.46, 0.46, 0.46, 6, 8, [1.0, 0.82, 0.26], 0.15, 0.2);
    }
  }

  // Coastal hangar & control tower
  const apron = pt(18, -24, 0);
  mb.addBox(apron[0], apron[1] + 3.2, apron[2], 18, 6.4, 14, [0.95, 0.91, 0.85], 0.55, 0, -RUNWAY.headingRad);
  mb.addBox(apron[0], apron[1] + 6.9, apron[2], 19.2, 1.1, 15.2, [0.82, 0.34, 0.20], 0.6, 0, -RUNWAY.headingRad);
  const twr = pt(36, -24, 0);
  mb.addBox(twr[0], twr[1] + 4.5, twr[2], 7.5, 9.0, 7.5, [0.95, 0.92, 0.86], 0.55, 0, -RUNWAY.headingRad);
  mb.addBox(twr[0], twr[1] + 10.2, twr[2], 8.6, 2.8, 8.6, [0.16, 0.34, 0.48], 0.14, 0.4, -RUNWAY.headingRad);
  mb.addBox(twr[0], twr[1] + 12.0, twr[2], 9.6, 0.8, 9.6, [0.95, 0.92, 0.86], 0.5, 0, -RUNWAY.headingRad);

  // Orange windsock
  const ws = pt(8, 17, 0);
  mb.addCylinder(ws[0], ws[1], ws[2], ws[0], ws[1] + 8, ws[2], 0.22, 0.16, 6, [0.9, 0.9, 0.9], 0.4, 0.2);
  mb.addCylinder(ws[0], ws[1] + 7.6, ws[2], ws[0] + 4.2, ws[1] + 7.1, ws[2] - 1.2, 0.65, 0.30, 8, [0.98, 0.34, 0.10], 0.45, 0);
  return mb.build();
}

function buildPropsAndVillageMesh() {
  const mb = new MeshBuilder();
  const rng = createRng(20261221);

  // 1. Red-and-White Striped Lighthouse on the sunset headland (108, h, -44)
  {
    const lx = 108, lz = -44;
    const ly = getTerrainHeight(lx, lz);
    mb.addCylinder(lx, ly - 3, lz, lx, ly + 2.4, lz, 7.6, 6.4, 12, [0.64, 0.58, 0.52], 0.85, 0);
    const bands = [
      { y0: 2.4, y1: 6.8, r0: 4.8, r1: 4.35, col: [0.97, 0.94, 0.90] },
      { y0: 6.8, y1: 11.2, r0: 4.35, r1: 3.9, col: [0.86, 0.18, 0.14] },
      { y0: 11.2, y1: 15.6, r0: 3.9, r1: 3.45, col: [0.97, 0.94, 0.90] },
      { y0: 15.6, y1: 20.0, r0: 3.45, r1: 3.0, col: [0.86, 0.18, 0.14] },
      { y0: 20.0, y1: 23.8, r0: 3.0, r1: 2.65, col: [0.97, 0.94, 0.90] },
    ];
    for (const b of bands) {
      mb.addCylinder(lx, ly + b.y0, lz, lx, ly + b.y1, lz, b.r0, b.r1, 14, b.col, 0.42, 0.04, false);
    }
    mb.addCylinder(lx, ly + 23.6, lz, lx, ly + 24.7, lz, 3.7, 3.7, 14, [0.22, 0.25, 0.30], 0.5, 0.2);
    mb.addCylinder(lx, ly + 24.7, lz, lx, ly + 28.0, lz, 2.4, 2.4, 12, [1.0, 0.88, 0.42], 0.12, 0.15, false);
    mb.addCylinder(lx, ly + 28.0, lz, lx, ly + 31.4, lz, 2.9, 0.25, 12, [0.84, 0.16, 0.13], 0.32, 0.1);
    mb.addBox(lx + 9.2, ly + 2.4, lz + 5.2, 8.6, 5.0, 6.4, [0.96, 0.92, 0.86], 0.6, 0, 0.25);
    mb.addBox(lx + 9.2, ly + 5.4, lz + 5.2, 9.4, 1.3, 7.2, [0.84, 0.33, 0.20], 0.62, 0, 0.25);
  }

  // 2. Coastal Mediterranean-Caribbean Village along the sunny bay slope
  const roofPalette = [
    [0.84, 0.34, 0.20],
    [0.90, 0.44, 0.24],
    [0.74, 0.28, 0.18],
    [0.92, 0.52, 0.28],
  ];
  const wallPalette = [
    [0.97, 0.93, 0.87],
    [0.95, 0.89, 0.80],
    [0.94, 0.94, 0.92],
    [0.98, 0.88, 0.78],
  ];
  const addVilla = (vx, vz, w, h, d, rot) => {
    const vy = getTerrainHeight(vx, vz);
    if (vy < 2.0 || vy > 34) return;
    const wall = wallPalette[Math.floor(rng() * wallPalette.length)];
    const roof = roofPalette[Math.floor(rng() * roofPalette.length)];
    mb.addBox(vx, vy - 1.4, vz, w * 1.04, 3.2, d * 1.04, [0.64, 0.58, 0.52], 0.85, 0, rot);
    mb.addBox(vx, vy + h * 0.5, vz, w, h, d, wall, 0.6, 0, rot);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const xf = (x, y, z) => [vx + x * cs - z * sn, vy + y, vz + x * sn + z * cs];
    const hw = w * 0.58, hd = d * 0.58, rh = h + 2.2;
    const e0 = xf(-hw, h, hd), e1 = xf(hw, h, hd), e2 = xf(hw, h, -hd), e3 = xf(-hw, h, -hd);
    const r0 = xf(0, rh, hd * 0.68), r1 = xf(0, rh, -hd * 0.68);
    mb.addQuad(e0, e1, r0, r0, roof, 0.62, 0);
    mb.addQuad(e1, e2, r1, r0, roof, 0.62, 0);
    mb.addQuad(e2, e3, r1, r1, roof, 0.62, 0);
    mb.addQuad(e3, e0, r0, r1, roof, 0.62, 0);
    // Warm sunset-lit glowing cottage windows
    mb.addBox(vx + Math.sin(rot) * (d * 0.51), vy + h * 0.56, vz + Math.cos(rot) * (d * 0.51), w * 0.48, h * 0.28, 0.35, [0.98, 0.78, 0.38], 0.2, 0.1, rot);
  };

  for (let i = 0; i < 66; i++) {
    const vx = 135 + rng() * 150;
    const vz = -52 + rng() * 124;
    if (Math.hypot(vx - 108, vz + 44) < 22) continue;
    const rw = runwayLocalCoords(vx, vz);
    if (rw.along > -35 && rw.along < RUNWAY.length + 35 && Math.abs(rw.across) < 42) continue;
    addVilla(vx, vz, 6.2 + rng() * 5.8, 4.2 + rng() * 4.2, 5.4 + rng() * 4.8, rng() * Math.PI);
  }

  // 3. Wooden Harbor Piers
  const piers = [
    { x: 96, z: -18, len: 24, rot: -2.45 },
    { x: 118, z: 24, len: 26, rot: -2.75 },
    { x: 132, z: -90, len: 24, rot: -2.2 },
    { x: -165, z: -110, len: 22, rot: 0.55 },
  ];
  for (const pr of piers) {
    const dx = Math.cos(pr.rot), dz = Math.sin(pr.rot);
    const cx = pr.x + dx * pr.len * 0.5, cz = pr.z + dz * pr.len * 0.5;
    mb.addBox(cx, 1.35, cz, pr.len, 0.5, 4.2, [0.56, 0.38, 0.23], 0.78, 0, -pr.rot);
    for (let t = 0.1; t <= 0.95; t += 0.28) {
      const px = pr.x + dx * pr.len * t, pz = pr.z + dz * pr.len * t;
      mb.addCylinder(px - dz * 1.8, -2.5, pz + dx * 1.8, px - dz * 1.8, 2.0, pz + dx * 1.8, 0.26, 0.22, 6, [0.36, 0.25, 0.15], 0.85, 0);
      mb.addCylinder(px + dz * 1.8, -2.5, pz - dx * 1.8, px + dz * 1.8, 2.0, pz - dx * 1.8, 0.26, 0.22, 6, [0.36, 0.25, 0.15], 0.85, 0);
    }
  }

  // 4. Dense Curved Coconut Palm Trees lining the lighthouse headland, runway edge & beaches
  const addPalm = (px, pz, scale) => {
    const py = getTerrainHeight(px, pz);
    if (py < 0.8 || py > 56) return;
    const lean = (rng() - 0.5) * 3.4 * scale;
    const leanZ = (rng() - 0.5) * 3.4 * scale;
    const h = (8.5 + rng() * 5.0) * scale;
    const mid = [px + lean * 0.45, py + h * 0.52, pz + leanZ * 0.45];
    const top = [px + lean, py + h, pz + leanZ];
    mb.addCylinder(px, py - 0.6, pz, mid[0], mid[1], mid[2], 0.62 * scale, 0.42 * scale, 6, [0.50, 0.35, 0.20], 0.85, 0, false);
    mb.addCylinder(mid[0], mid[1], mid[2], top[0], top[1], top[2], 0.42 * scale, 0.26 * scale, 6, [0.50, 0.35, 0.20], 0.85, 0, false);
    const frondCol = [lerp(0.20, 0.38, rng()), lerp(0.52, 0.72, rng()), lerp(0.12, 0.22, rng())];
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + rng() * 0.35;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = (4.6 + rng() * 1.6) * scale;
      const w = 1.3 * scale;
      const p1 = [top[0] + ca * len * 0.55 - sa * w, top[1] + 0.95 * scale, top[2] + sa * len * 0.55 + ca * w];
      const p2 = [top[0] + ca * len * 0.55 + sa * w, top[1] + 0.95 * scale, top[2] + sa * len * 0.55 - ca * w];
      const pTip = [top[0] + ca * len, top[1] - 1.5 * scale, top[2] + sa * len];
      mb.addTri(top, p1, pTip, frondCol, 0.65, 0);
      mb.addTri(top, pTip, p2, frondCol, 0.65, 0);
    }
  };

  for (let i = 0; i < 290; i++) {
    const px = -430 + rng() * 900;
    const pz = -460 + rng() * 680;
    const rw = runwayLocalCoords(px, pz);
    if (rw.along > -24 && rw.along < RUNWAY.length + 24 && Math.abs(rw.across) < 26) continue;
    if (Math.hypot(px - 108, pz + 44) < 11) continue;
    const h = getTerrainHeight(px, pz);
    if (h > 1.0 && h < 52) addPalm(px, pz, 0.88 + rng() * 0.5);
  }

  // 5. Layered Multi-Crown Hillside Trees
  for (let i = 0; i < 190; i++) {
    const tx = -420 + rng() * 880;
    const tz = -520 + rng() * 720;
    const rw = runwayLocalCoords(tx, tz);
    if (rw.along > -28 && rw.along < RUNWAY.length + 28 && Math.abs(rw.across) < 30) continue;
    const h = getTerrainHeight(tx, tz);
    if (h > 6 && h < 86) {
      const r = 3.2 + rng() * 3.5;
      const trunkH = r * 0.85;
      mb.addCylinder(tx, h - 0.5, tz, tx, h + trunkH, tz, r * 0.18, r * 0.12, 5, [0.44, 0.31, 0.19], 0.85, 0, false);
      const col1 = [lerp(0.18, 0.34, rng()), lerp(0.46, 0.68, rng()), lerp(0.12, 0.22, rng())];
      const col2 = [col1[0] * 1.15, Math.min(0.82, col1[1] * 1.10), col1[2] * 1.05];
      mb.addSphere(tx, h + trunkH + r * 0.45, tz, r * 1.05, r * 0.72, r * 1.05, 5, 7, col1, 0.78, 0);
      mb.addSphere(tx + r * 0.55, h + trunkH + r * 0.22, tz - r * 0.35, r * 0.72, r * 0.54, r * 0.72, 5, 6, col2, 0.78, 0);
      mb.addSphere(tx - r * 0.48, h + trunkH + r * 0.18, tz + r * 0.42, r * 0.68, r * 0.50, r * 0.68, 5, 6, col1, 0.78, 0);
    }
  }

  return mb.build();
}

// Sculpted low-poly golden-hour clouds: glowing apricot-gold undersides, coral-lavender tops!
function buildCloudMesh() {
  const mb = new MeshBuilder();
  const rng = createRng(9021);
  const puffOffsets = [
    [0, 0, 0, 1.15, 0.62, 0.90],
    [-1.02, -0.14, 0.12, 0.84, 0.48, 0.72],
    [1.06, -0.10, -0.08, 0.88, 0.52, 0.74],
    [0.34, 0.42, 0.16, 0.72, 0.58, 0.66],
    [-0.44, 0.32, -0.18, 0.66, 0.50, 0.60],
    [0.12, -0.24, 0.48, 0.74, 0.38, 0.62],
  ];
  const shadeSunsetCloud = (_p, n) => {
    // Low setting sun lights cloud bellies warm molten amber-orange; tops fade dusty coral-rose
    const belly = clamp(0.5 - n[1] * 0.5, 0, 1);
    return [
      lerp(0.86, 1.00, belly),
      lerp(0.46, 0.74, belly),
      lerp(0.48, 0.42, belly),
    ];
  };
  for (const [ox, oy, oz, rx, ry, rz] of puffOffsets) {
    const jx = (rng() - 0.5) * 0.15;
    mb.addSphere(ox * 18 + jx, oy * 13, oz * 15, rx * 17, ry * 14, rz * 15, 5, 7, [1, 1, 1], 0.88, 0, shadeSunsetCloud);
  }
  return mb.build();
}

function buildSailboatMesh() {
  const mb = new MeshBuilder();
  const hull = [0.97, 0.95, 0.92];
  const deck = [0.76, 0.52, 0.32];
  const stripe = [0.10, 0.38, 0.66];
  mb.addBox(0, 0.7, 0, 3.0, 1.25, 9.0, hull, 0.3, 0.06);
  mb.addTri([-1.5, 1.32, -4.5], [1.5, 1.32, -4.5], [0, 1.48, -7.6], deck, 0.48, 0);
  mb.addTri([-1.5, 0.1, -4.5], [0, 1.48, -7.6], [-1.5, 1.32, -4.5], hull, 0.3, 0);
  mb.addTri([1.5, 1.32, -4.5], [0, 1.48, -7.6], [1.5, 0.1, -4.5], hull, 0.3, 0);
  mb.addBox(0, 1.42, 0.5, 2.2, 0.55, 4.4, stripe, 0.32, 0.06);
  mb.addCylinder(0, 1.2, -0.8, 0, 12.6, -0.8, 0.13, 0.08, 6, [0.85, 0.88, 0.90], 0.3, 0.4);
  // Crisp billowing sails catching golden sunset light
  const sail = [0.99, 0.95, 0.88];
  mb.addTri([0, 2.4, -0.6], [0.65, 5.6, 2.0], [0, 12.3, -0.7], sail, 0.68, 0);
  mb.addTri([0, 2.4, -0.6], [0, 2.4, 4.4], [0.65, 5.6, 2.0], sail, 0.68, 0);
  mb.addTri([0, 2.2, -1.1], [0, 11.2, -1.0], [-0.4, 2.3, -6.6], [0.97, 0.94, 0.90], 0.68, 0);
  // Long dynamic upward-facing frothy white wake
  mb.addTri([-1.2, 0.24, 4.5], [-4.2, 0.20, 25.5], [1.2, 0.24, 4.5], [0.98, 0.97, 0.95], 0.82, 0);
  mb.addTri([1.2, 0.24, 4.5], [-4.2, 0.20, 25.5], [4.2, 0.20, 25.5], [0.98, 0.97, 0.95], 0.82, 0);
  return mb.build();
}

function buildSpeedboatMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0.65, 0, 2.6, 0.95, 6.4, [0.97, 0.96, 0.95], 0.22, 0.1);
  mb.addBox(0, 1.25, 0.4, 2.0, 0.5, 2.5, [0.94, 0.28, 0.10], 0.22, 0.1);
  mb.addTri([-1.3, 1.1, -3.2], [1.3, 1.1, -3.2], [0, 1.2, -6.0], [0.96, 0.95, 0.94], 0.22, 0.1);
  mb.addTri([-1.2, 0.24, 3.2], [-5.2, 0.20, 28.0], [1.2, 0.24, 3.2], [0.98, 0.98, 0.96], 0.82, 0);
  mb.addTri([1.2, 0.24, 3.2], [-5.2, 0.20, 28.0], [5.2, 0.20, 28.0], [0.98, 0.98, 0.96], 0.82, 0);
  return mb.build();
}

// Detailed soaring coastal seagull with white body & crisp dark wingtips
function buildBirdMesh() {
  const mb = new MeshBuilder();
  const white = [0.99, 0.98, 0.96];
  const tip = [0.16, 0.20, 0.26];
  mb.addSphere(0, 0, 0, 0.24, 0.20, 0.95, 5, 6, white, 0.6, 0);
  mb.addTri([-0.14, 0.04, -0.36], [-2.2, 0.55, 0.14], [-0.14, 0.04, 0.36], white, 0.6, 0);
  mb.addTri([-2.2, 0.55, 0.14], [-3.5, 0.18, 0.58], [-1.85, 0.40, 0.36], tip, 0.6, 0);
  mb.addTri([0.14, 0.04, -0.36], [0.14, 0.04, 0.36], [2.2, 0.55, 0.14], white, 0.6, 0);
  mb.addTri([2.2, 0.55, 0.14], [1.85, 0.40, 0.36], [3.5, 0.18, 0.58], tip, 0.6, 0);
  return mb.build();
}

// Rich 24k polished metallic golden rally gate ring (deep bronze-gold core so ACES tone-mapping gleams rich gold!)
function buildGateRingMesh() {
  const mb = new MeshBuilder();
  mb.addTorus(14.0, 2.25, 52, 20, (_u, v) => {
    const rim = Math.cos(v) * 0.5 + 0.5;
    return [
      lerp(0.56, 0.88, rim),
      lerp(0.24, 0.48, rim),
      lerp(0.01, 0.04, rim),
    ];
  }, 0.14, 0.94);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r = 11.6;
    mb.addBox(ca * r, sa * r, 0, 1.4, 1.4, 2.5, [0.96, 0.68, 0.14], 0.14, 0.88, 0);
  }
  return mb.build();
}

// Floating orange-and-white racing anchor buoy sitting on the sea beneath harbor gates
function buildBuoyMesh() {
  const mb = new MeshBuilder();
  mb.addCylinder(0, -0.4, 0, 0, 1.8, 0, 2.2, 2.0, 12, [0.96, 0.36, 0.08], 0.35, 0.05);
  mb.addCylinder(0, 1.8, 0, 0, 3.0, 0, 1.9, 1.2, 12, [0.97, 0.96, 0.94], 0.35, 0.05);
  mb.addSphere(0, 3.3, 0, 0.65, 0.65, 0.65, 6, 8, [1.0, 0.82, 0.22], 0.15, 0.2);
  return mb.build();
}

function buildThermalRibbonMesh() {
  const mb = new MeshBuilder();
  const turns = 2.6, segs = 46, height = 105, rad = 22, bandW = 2.4;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = t0 * turns * Math.PI * 2, a1 = t1 * turns * Math.PI * 2;
    const r0 = rad * (0.82 + t0 * 0.35), r1 = rad * (0.82 + t1 * 0.35);
    const y0 = t0 * height, y1 = t1 * height;
    const p00 = [Math.cos(a0) * r0, y0, Math.sin(a0) * r0];
    const p01 = [Math.cos(a0) * r0, y0 + bandW, Math.sin(a0) * r0];
    const p10 = [Math.cos(a1) * r1, y1, Math.sin(a1) * r1];
    const p11 = [Math.cos(a1) * r1, y1 + bandW, Math.sin(a1) * r1];
    const col = [lerp(0.45, 1.0, t0), lerp(0.92, 0.88, t0), lerp(1.0, 0.56, t0)];
    mb.addQuad(p00, p10, p11, p01, col, 0.25, 0.1);
  }
  return mb.build();
}

// Routes aligned so the harbor gate chain sweeps straight toward the golden-hour sun & Runway 09!
export const ROUTES = {
  rally: {
    id: 'rally',
    name: 'CORAL KEYS',
    fullName: 'Coral Loop Grand Rally',
    windKt: 8,
    windVec: [2.8, 0, -1.8],
    distNm: '3.4 NM',
    startPos: [-74, 44, 108],
    startYaw: 0.62,
    startPitch: -0.02,
    startRoll: 0.22,
    gates: [
      { pos: [-28, 42, 46] },
      { pos: [12, 38, -8] },
      { pos: [54, 34, -64] },   // Gate 03: over harbor right beside lighthouse & sunset sun-path!
      { pos: [96, 36, -124] },  // Gate 04: curving cleanly past Runway 09 headland
      { pos: [88, 52, -228] },  // Gate 05: sweeping across golden bay
      { pos: [-26, 68, -296] },
      { pos: [-156, 58, -220] },
      { pos: [-122, 42, -110] },
      { pos: [38, 28, -50] },   // Gate 09: lines straight into Runway 09 threshold!
    ],
    thermals: [
      { pos: [16, 4, -22], radius: 48, height: 130, liftFpm: 940 },
      { pos: [-48, 4, -280], radius: 48, height: 145, liftFpm: 1020 },
      { pos: [-144, 4, -162], radius: 44, height: 125, liftFpm: 880 },
      { pos: [215, 12, -265], radius: 50, height: 155, liftFpm: 960 },
    ],
  },
  sprint: {
    id: 'sprint',
    name: 'LIGHTHOUSE SPRINT',
    fullName: 'Lighthouse Bay Sprint',
    windKt: 12,
    windVec: [4.6, 0, 2.8],
    distNm: '2.8 NM',
    startPos: [-58, 36, 98],
    startYaw: 0.62,
    startPitch: -0.03,
    startRoll: 0.24,
    gates: [
      { pos: [-16, 32, 30] },
      { pos: [32, 30, -34] },
      { pos: [74, 32, -88] },
      { pos: [76, 44, -168] },
      { pos: [-16, 50, -230] },
      { pos: [-116, 44, -210] },
      { pos: [-134, 36, -112] },
      { pos: [-46, 30, -68] },
      { pos: [52, 24, -64] },
    ],
    thermals: [
      { pos: [38, 4, -48], radius: 44, height: 115, liftFpm: 980 },
      { pos: [-96, 4, -218], radius: 46, height: 130, liftFpm: 920 },
      { pos: [-68, 4, -92], radius: 40, height: 115, liftFpm: 860 },
    ],
  },
  free: {
    id: 'free',
    name: 'HARBOR CIRCUIT',
    fullName: 'Harbor Circuit Free Flight',
    windKt: 4,
    windVec: [1.5, 0, -1.0],
    distNm: 'OPEN',
    startPos: [-65, 52, 105],
    startYaw: 0.58,
    startPitch: 0.0,
    startRoll: 0.0,
    gates: [
      { pos: [-18, 44, 24] },
      { pos: [36, 42, -46] },
      { pos: [82, 40, -118] },
      { pos: [4, 62, -255] },
      { pos: [-148, 56, -206] },
      { pos: [-102, 42, -96] },
      { pos: [34, 28, -56] },
      { pos: [148, 46, 10] },
      { pos: [32, 42, 62] },
    ],
    thermals: [
      { pos: [26, 4, -40], radius: 46, height: 130, liftFpm: 940 },
      { pos: [-114, 4, -174], radius: 48, height: 140, liftFpm: 980 },
      { pos: [180, 10, -255], radius: 52, height: 160, liftFpm: 1050 },
    ],
  },
};

export function createWorld(renderer) {
  const terrainMesh = renderer.uploadMesh(buildTerrainMesh());
  const oceanRaw = buildOceanMesh();
  const oceanMesh = renderer.uploadOceanMesh(oceanRaw.vertices, oceanRaw.indices);
  const runwayMesh = renderer.uploadMesh(buildRunwayAndAirportMesh());
  const propsMesh = renderer.uploadMesh(buildPropsAndVillageMesh());
  const cloudMesh = renderer.uploadMesh(buildCloudMesh());
  const sailboatMesh = renderer.uploadMesh(buildSailboatMesh());
  const speedboatMesh = renderer.uploadMesh(buildSpeedboatMesh());
  const birdMesh = renderer.uploadMesh(buildBirdMesh());
  const gateMesh = renderer.uploadMesh(buildGateRingMesh());
  const buoyMesh = renderer.uploadMesh(buildBuoyMesh());
  const thermalMesh = renderer.uploadMesh(buildThermalRibbonMesh());

  const rng = createRng(8844);
  const clouds = [];
  // Dramatic sculpted sunset cloud deck framing the golden sky & low sun
  const heroClouds = [
    [-190, 138, -210, 2.3],
    [-40, 152, -310, 2.6],
    [95, 132, -360, 2.2],
    [260, 148, -420, 2.7],
    [420, 138, -320, 2.5],
    [-340, 145, -120, 2.4],
    [460, 165, -80, 2.2],
    [140, 188, -490, 3.0],
    [-140, 175, -450, 2.8],
  ];
  for (const [x, y, z, sc] of heroClouds) {
    clouds.push({ x, y, z, scale: sc, speed: 1.4 + rng() * 1.3, rot: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const dist = 600 + rng() * 420;
    clouds.push({
      x: Math.cos(a) * dist,
      y: 145 + rng() * 90,
      z: Math.sin(a) * dist - 160,
      scale: 2.0 + rng() * 1.5,
      speed: 1.2 + rng() * 1.6,
      rot: rng() * Math.PI * 2,
    });
  }

  // Cruising harbor sailboats & speedboats carving white wakes beneath the golden gates
  const boats = [
    { cx: 64, cz: -46, rx: 24, rz: 18, phase: 0.6, speed: 0.08, type: 'sail' },
    { cx: 18, cz: -72, rx: 28, rz: 22, phase: 1.9, speed: 0.07, type: 'sail' },
    { cx: 92, cz: -102, rx: 20, rz: 22, phase: 2.9, speed: 0.09, type: 'sail' },
    { cx: -32, cz: -58, rx: 26, rz: 20, phase: 4.1, speed: 0.06, type: 'sail' },
    { cx: 122, cz: -162, rx: 24, rz: 20, phase: 5.0, speed: 0.08, type: 'sail' },
    { cx: 46, cz: 18, rx: 20, rz: 22, phase: 0.9, speed: 0.07, type: 'sail' },
    { cx: 28, cz: -28, rx: 36, rz: 24, phase: 1.2, speed: 0.25, type: 'speed' },
    { cx: 78, cz: -134, rx: 32, rz: 22, phase: 3.4, speed: 0.22, type: 'speed' },
  ];

  // Soaring coastal seagulls including close harbor gulls visible beside the plane & gates!
  const birds = [
    { cx: 12, cy: 36, cz: -22, r: 22, phase: 0.4, speed: 0.35, flapSpeed: 6.4 },
    { cx: 26, cy: 40, cz: -38, r: 26, phase: 1.8, speed: 0.32, flapSpeed: 5.8 },
    { cx: 4, cy: 32, cz: -6, r: 18, phase: 3.1, speed: 0.38, flapSpeed: 6.8 },
    { cx: 48, cy: 44, cz: -56, r: 28, phase: 4.5, speed: 0.30, flapSpeed: 5.5 },
    { cx: -12, cy: 38, cz: 14, r: 20, phase: 2.3, speed: 0.36, flapSpeed: 6.2 },
    { cx: 68, cy: 42, cz: -84, r: 30, phase: 0.9, speed: 0.31, flapSpeed: 6.0 },
  ];
  for (let i = 0; i < 16; i++) {
    birds.push({
      cx: -60 + rng() * 240,
      cy: 38 + rng() * 52,
      cz: -220 + rng() * 240,
      r: 22 + rng() * 40,
      phase: rng() * Math.PI * 2,
      speed: 0.28 + rng() * 0.22,
      flapSpeed: 5.2 + rng() * 2.5,
    });
  }

  function buildGateList(routeId) {
    const route = ROUTES[routeId] || ROUTES.rally;
    return route.gates.map((g, idx) => {
      const next = idx < route.gates.length - 1 ? route.gates[idx + 1].pos : RUNWAY.start;
      const prev = idx > 0 ? route.gates[idx - 1].pos : route.startPos;
      const tangent = v3Norm(v3Sub(next, prev));
      const right = v3Norm(v3Cross([0, 1, 0], tangent));
      const up = v3Cross(tangent, right);
      return {
        index: idx,
        pos: [...g.pos],
        forward: tangent,
        right,
        up,
        radius: 15.5,
        cleared: false,
        clearedTime: 0,
      };
    });
  }

  return {
    meshes: {
      terrainMesh,
      oceanMesh,
      runwayMesh,
      propsMesh,
      cloudMesh,
      sailboatMesh,
      speedboatMesh,
      birdMesh,
      gateMesh,
      buoyMesh,
      thermalMesh,
    },
    clouds,
    boats,
    birds,
    buildGateList,
    render(r, time, gates, activeGateIdx, thermals) {
      r.drawOcean(oceanMesh);
      r.drawMesh(terrainMesh, m4Identity(), { receiveShadow: true });
      r.drawMesh(runwayMesh, m4Identity(), { receiveShadow: true });
      r.drawMesh(propsMesh, m4Identity(), { receiveShadow: true });

      // Sculpted coral-amber sunset clouds with warm under-glow
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const cx = ((c.x + time * c.speed + 1100) % 2200) - 1100;
        const m = m4Mul(m4Mul(m4Translate(cx, c.y, c.z), m4RotateY(c.rot)), m4Scale(c.scale, c.scale, c.scale));
        r.drawMesh(cloudMesh, m, { emissive: [0.24, 0.13, 0.08] });
      }

      // Sailboats & speedboats with bright sunlit foam wakes
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i];
        const a = b.phase + time * b.speed;
        const x = b.cx + Math.cos(a) * b.rx;
        const z = b.cz + Math.sin(a) * b.rz;
        const vx = -Math.sin(a) * b.rx;
        const vz = Math.cos(a) * b.rz;
        const yaw = Math.atan2(vx, -vz);
        const bob = Math.sin(time * 2.1 + b.phase) * 0.22;
        const m = m4Mul(m4Translate(x, bob, z), m4RotateY(-yaw));
        r.drawMesh(b.type === 'sail' ? sailboatMesh : speedboatMesh, m, { doubleSided: true });
      }

      // Soaring coastal seagulls
      for (let i = 0; i < birds.length; i++) {
        const bd = birds[i];
        const a = bd.phase + time * bd.speed;
        const x = bd.cx + Math.cos(a) * bd.r;
        const z = bd.cz + Math.sin(a) * bd.r;
        const y = bd.cy + Math.sin(time * 1.4 + bd.phase) * 2.8;
        const yaw = Math.atan2(-Math.sin(a), -Math.cos(a));
        const flap = 0.68 + Math.sin(time * bd.flapSpeed + bd.phase) * 0.42;
        const m = m4Mul(m4Mul(m4Translate(x, y, z), m4RotateY(-yaw)), m4Scale(1.25, flap, 1.25));
        r.drawMesh(birdMesh, m, { doubleSided: true });
      }

      // Golden rally gate rings + floating sea anchor buoys + glowing golden sparkles
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.cleared) continue;
        const isCurrent = i === activeGateIdx;
        const isUpcoming = i > activeGateIdx && i <= activeGateIdx + 3;
        const pulse = isCurrent ? 1 + Math.sin(time * 4.2) * 0.025 : 1;
        const baseM = m4FromBasis(g.pos, g.right, g.up, g.forward);
        const m = m4Mul(baseM, m4Scale(pulse, pulse, pulse));
        const emissive = isCurrent
          ? [0.09, 0.04, 0.0]
          : isUpcoming
            ? [0.05, 0.02, 0.0]
            : [0.02, 0.01, 0.0];
        const alpha = isCurrent ? 1.0 : isUpcoming ? 0.96 : 0.74;
        r.drawMesh(gateMesh, m, { emissive, alpha });

        // Twin floating orange-white racing anchor buoys on the water beneath over-water gates
        if (getTerrainHeight(g.pos[0], g.pos[2]) < -1.0) {
          const bob = Math.sin(time * 2.3 + i) * 0.25;
          for (const side of [-10.5, 10.5]) {
            const bx = g.pos[0] + g.right[0] * side;
            const bz = g.pos[2] + g.right[2] * side;
            r.drawMesh(buoyMesh, m4Translate(bx, bob, bz));
          }
        }

        if (isCurrent || isUpcoming) {
          const count = isCurrent ? 16 : 9;
          for (let s = 0; s < count; s++) {
            const ang = (s / count) * Math.PI * 2 + time * (isCurrent ? 0.9 : 0.45);
            const rad = 14.2 + Math.sin(time * 2.8 + s * 1.7) * 3.4;
            const drift = Math.cos(time * 2.1 + s * 2.3) * 2.8;
            const p = v3Add(
              v3Add(g.pos, v3Scale(g.right, Math.cos(ang) * rad)),
              v3Add(v3Scale(g.up, Math.sin(ang) * rad), v3Scale(g.forward, drift)),
            );
            r.pushParticle(p, 1.0, 0.76, 0.18, isCurrent ? 0.84 : 0.52, isCurrent ? 1.8 : 1.3);
          }
        }
      }

      // Thermal updraft ribbons & rising golden-cyan sparkles
      for (let i = 0; i < thermals.length; i++) {
        const th = thermals[i];
        const spinM = m4Mul(m4Translate(th.pos[0], th.pos[1], th.pos[2]), m4RotateY(time * 0.75 + i));
        r.drawMesh(thermalMesh, spinM, {
          emissive: [0.16, 0.36, 0.42],
          alpha: 0.22,
          doubleSided: true,
          noDepthWrite: true,
        });
        for (let k = 0; k < 12; k++) {
          const frac = ((time * 0.22 + k / 12 + i * 0.17) % 1);
          const ang = frac * Math.PI * 6 + i * 1.3;
          const rad = th.radius * (0.35 + frac * 0.45);
          const p = [
            th.pos[0] + Math.cos(ang) * rad,
            th.pos[1] + frac * th.height,
            th.pos[2] + Math.sin(ang) * rad,
          ];
          const fade = Math.sin(frac * Math.PI);
          r.pushParticle(p, 0.55, 0.92, 1.0, fade * 0.66, 1.9);
        }
      }
    },
  };
}
