// Procedural Coral Keys archipelago, runway, lighthouse, coastal village,
// animated sailboats, seabirds, cumulus clouds, golden gate rings, and thermals.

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
  v3Dist,
  v3Norm,
  v3Scale,
  v3Sub,
} from './math.js';

// Runway definition: coastal shelf on the north-east bay shore.
export const RUNWAY = {
  start: [92, 6.2, -162],
  end: [316, 6.2, -268],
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

// Signed local coordinates relative to runway threshold (along: 0..length, across: -half..half)
export function runwayLocalCoords(x, z) {
  const dx = x - RUNWAY.start[0];
  const dz = z - RUNWAY.start[2];
  const along = dx * RUNWAY.dir[0] + dz * RUNWAY.dir[2];
  const across = dx * RUNWAY.right[0] + dz * RUNWAY.right[2];
  return { along, across };
}

// Island lobes defining the Coral Keys archipelago elevation profile.
const ISLAND_LOBES = [
  // Main East Coastal Key (village + lighthouse headland + hills)
  { x: 145, z: -55, rx: 68, rz: 58, h: 16, rocky: 0.7 },     // Lighthouse headland
  { x: 245, z: 18, rx: 140, rz: 120, h: 38, rocky: 0.25 },   // Coastal village slope
  { x: 355, z: -130, rx: 175, rz: 165, h: 98, rocky: 0.45 }, // East ridge
  { x: 255, z: -265, rx: 175, rz: 150, h: 52, rocky: 0.2 },  // Runway coastal shelf backing
  { x: 385, z: -385, rx: 205, rz: 185, h: 158, rocky: 0.6 }, // Tall northeast emerald peak
  // North background volcanic peaks across the bay
  { x: 95, z: -520, rx: 190, rz: 155, h: 132, rocky: 0.5 },
  { x: -120, z: -570, rx: 225, rz: 165, h: 148, rocky: 0.55 },
  { x: -340, z: -480, rx: 190, rz: 160, h: 112, rocky: 0.4 },
  // West Lagoon Key (left side of bay with lush hill and beaches)
  { x: -245, z: -145, rx: 145, rz: 118, h: 66, rocky: 0.2 },
  { x: -365, z: -25, rx: 135, rz: 115, h: 48, rocky: 0.25 },
  // South sandy shoal / small palm cay
  { x: -175, z: 195, rx: 95, rz: 76, h: 24, rocky: 0.1 },
  { x: 310, z: 240, rx: 125, rz: 98, h: 44, rocky: 0.2 },
];

// Subtle submerged sandbars that color the turquoise water bright aqua.
const SANDBARS = [
  { x: -18, z: -14, r: 62 },
  { x: 52, z: 45, r: 58 },
  { x: -95, z: -98, r: 74 },
  { x: 25, z: -195, r: 64 },
];

export function getTerrainHeight(x, z) {
  let h = -22;
  const nLarge = fbm2(x * 0.0042 + 7.1, z * 0.0042 - 3.4, 4);
  const nDetail = fbm2(x * 0.017 - 1.7, z * 0.017 + 4.9, 3);
  const ridge = Math.abs(fbm2(x * 0.0075 + 2.2, z * 0.0075 + 9.1, 3) - 0.5) * 2;

  for (let i = 0; i < ISLAND_LOBES.length; i++) {
    const l = ISLAND_LOBES[i];
    const dx = (x - l.x) / l.rx;
    const dz = (z - l.z) / l.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 2.3) continue;
    const falloff = Math.exp(-d2 * 1.95);
    const peakShape = Math.pow(falloff, 0.85) * l.h * (0.72 + nLarge * 0.52 + (1 - ridge) * 0.24 * l.rocky);
    const localH = -16 + peakShape + (nDetail - 0.5) * 7 * falloff;
    if (localH > h) h = localH;
  }

  // Carve sandy shallow shoals in the central turquoise lagoon
  for (let i = 0; i < SANDBARS.length; i++) {
    const s = SANDBARS[i];
    const d = Math.hypot(x - s.x, z - s.z) / s.r;
    if (d < 1.5) {
      const shoal = -1.6 - d * d * 4.5 + (nDetail - 0.5) * 1.1;
      if (shoal > h) h = shoal;
    }
  }

  // Grade a clean coastal shelf for Runway 09 and its approach safety apron
  const rw = runwayLocalCoords(x, z);
  const alongPad = Math.max(0, -rw.along - 18, rw.along - RUNWAY.length - 18);
  const acrossPad = Math.max(0, Math.abs(rw.across) - 20);
  const rwDist = Math.hypot(alongPad, acrossPad);
  if (rwDist < 55) {
    const blend = smoothstep(55, 8, rwDist);
    h = lerp(h, RUNWAY.start[1] - 0.35, blend);
  }

  // Grade flat lighthouse terrace on the headland
  const lhDist = Math.hypot(x - 132, z - (-66));
  if (lhDist < 22) {
    h = lerp(h, 11.8, smoothstep(22, 8, lhDist));
  }

  return h;
}

export function getWaterDepthFactor(x, z) {
  const h = getTerrainHeight(x, z);
  return clamp((-h) / 18, 0, 1);
}

// Build terrain mesh with sunlit stylized faceted shading & tropical biome colors.
function buildTerrainMesh() {
  const mb = new MeshBuilder();
  const minX = -680, maxX = 680;
  const minZ = -780, maxZ = 480;
  const step = 12;
  const cols = Math.floor((maxX - minX) / step);
  const rows = Math.floor((maxZ - minZ) / step);

  const heights = new Float32Array((cols + 1) * (rows + 1));
  for (let r = 0; r <= rows; r++) {
    const z = minZ + r * step;
    for (let c = 0; c <= cols; c++) {
      const x = minX + c * step;
      heights[r * (cols + 1) + c] = getTerrainHeight(x, z);
    }
  }

  const getH = (c, r) => heights[r * (cols + 1) + c];

  const colorTri = (a, b, c) => {
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const cz = (a[2] + b[2] + c[2]) / 3;
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    const slope = 1 - clamp(n[1], 0, 1);
    const tone = fbm2(cx * 0.025, cz * 0.025, 2);

    // Coastal sandy beach
    if (cy < 2.6) {
      return [
        lerp(0.86, 0.96, tone),
        lerp(0.79, 0.88, tone),
        lerp(0.58, 0.68, tone),
      ];
    }
    // Steep rocky coastal basalt cliff
    if (slope > 0.44 && cy < 48) {
      return [
        lerp(0.38, 0.48, tone),
        lerp(0.36, 0.44, tone),
        lerp(0.32, 0.40, tone),
      ];
    }
    // High sunlit mountain ridges (rich emerald to mossy sunlit jade)
    if (cy > 62) {
      const t = clamp((cy - 62) / 90, 0, 1);
      if (slope > 0.56) {
        return [lerp(0.20, 0.30, tone), lerp(0.40, 0.52, tone), lerp(0.28, 0.36, tone)];
      }
      return [
        lerp(0.16, 0.30, tone) * (1 - t * 0.14),
        lerp(0.50, 0.70, tone) * (1 - t * 0.08),
        lerp(0.20, 0.30, tone) + t * 0.05,
      ];
    }
    // Lush tropical hillsides
    return [
      lerp(0.22, 0.42, tone),
      lerp(0.58, 0.78, tone),
      lerp(0.16, 0.26, tone),
    ];
  };

  for (let r = 0; r < rows; r++) {
    const z0 = minZ + r * step;
    const z1 = z0 + step;
    for (let c = 0; c < cols; c++) {
      const x0 = minX + c * step;
      const x1 = x0 + step;
      const h00 = getH(c, r);
      const h10 = getH(c + 1, r);
      const h01 = getH(c, r + 1);
      const h11 = getH(c + 1, r + 1);
      // Skip purely underwater tiles far below sea surface
      if (h00 < -4.5 && h10 < -4.5 && h01 < -4.5 && h11 < -4.5) continue;

      const p00 = [x0, h00, z0];
      const p10 = [x1, h10, z0];
      const p01 = [x0, h01, z1];
      const p11 = [x1, h11, z1];

      // Alternate diagonal split for crisp natural low-poly facets
      if ((r + c) % 2 === 0) {
        mb.addTri(p00, p01, p10, colorTri(p00, p01, p10), 0.78, 0.0);
        mb.addTri(p10, p01, p11, colorTri(p10, p01, p11), 0.78, 0.0);
      } else {
        mb.addTri(p00, p01, p11, colorTri(p00, p01, p11), 0.78, 0.0);
        mb.addTri(p00, p11, p10, colorTri(p00, p11, p10), 0.78, 0.0);
      }
    }
  }
  return mb.build();
}

function buildOceanMesh() {
  // Dense inner lagoon grid + wide outer sea skirt to the horizon.
  const verts = [];
  const indices = [];
  const half = 2100;
  const segs = 136;

  // Non-linear coordinate mapping gives crisp shoreline detail near the islands
  const mapCoord = (u) => {
    const s = u * 2 - 1; // -1..1
    const curved = Math.sign(s) * Math.pow(Math.abs(s), 1.48);
    return curved * half;
  };

  for (let r = 0; r <= segs; r++) {
    const z = mapCoord(r / segs);
    for (let c = 0; c <= segs; c++) {
      const x = mapCoord(c / segs);
      const depth = getWaterDepthFactor(x, z);
      verts.push(x, 0, z, depth);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < segs; r++) {
    for (let c = 0; c < segs; c++) {
      const a = r * stride + c;
      const b = a + stride;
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
  // Upward-facing (+Y normal) runway quad helper
  const addFlat = (a0, a1, c0, c1, dy, col, rough = 0.68, metal = 0.02) => {
    mb.addQuad(pt(a0, c0, dy), pt(a0, c1, dy), pt(a1, c1, dy), pt(a1, c0, dy), col, rough, metal);
  };

  // Graded coastal apron & concrete curb shelf
  const shoulderCol = [0.68, 0.66, 0.58];
  addFlat(-10, RUNWAY.length + 10, -17, 17, -0.05, shoulderCol, 0.88, 0);

  // Main slate asphalt runway surface (clearly visible from bay and approach!)
  const asphalt = [0.22, 0.26, 0.31];
  addFlat(0, RUNWAY.length, -12, 12, 0.12, asphalt, 0.68, 0.04);

  // Side edge white stripes
  const white = [0.97, 0.98, 0.99];
  for (const side of [-10.8, 10.8]) {
    addFlat(2, RUNWAY.length - 2, side - 0.42, side + 0.42, 0.20, white, 0.5, 0);
  }

  // Threshold piano keys at both ends
  for (const baseAlong of [4, RUNWAY.length - 17]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const ac = i * 2.65;
      addFlat(baseAlong, baseAlong + 12.5, ac - 0.78, ac + 0.78, 0.22, white, 0.48, 0);
    }
  }

  // Centerline dashes
  for (let a = 24; a < RUNWAY.length - 26; a += 18) {
    addFlat(a, a + 10.0, -0.55, 0.55, 0.22, white, 0.48, 0);
  }

  // Touchdown zone bars
  for (const a of [34, RUNWAY.length - 44]) {
    for (const s of [-5.4, 5.4]) {
      addFlat(a, a + 13, s - 1.2, s + 1.2, 0.22, white, 0.48, 0);
    }
  }

  // Runway edge marker lamps
  const lampCol = [1.0, 0.88, 0.45];
  for (let a = 4; a <= RUNWAY.length - 4; a += 22) {
    for (const s of [-12.6, 12.6]) {
      const p = pt(a, s, 0.4);
      mb.addBox(p[0], p[1] - 0.15, p[2], 0.55, 0.7, 0.55, [0.2, 0.24, 0.28], 0.5, 0.3);
      mb.addSphere(p[0], p[1] + 0.35, p[2], 0.42, 0.42, 0.42, 6, 8, lampCol, 0.2, 0.1);
    }
  }

  // Coastal apron & modern tropical hangar beside threshold
  const apron = pt(18, -24, 0.0);
  mb.addBox(apron[0], apron[1] + 3.2, apron[2], 18, 6.4, 14, [0.94, 0.93, 0.90], 0.55, 0.0, -RUNWAY.headingRad);
  mb.addBox(apron[0], apron[1] + 6.9, apron[2], 19.2, 1.1, 15.2, [0.80, 0.36, 0.24], 0.6, 0.0, -RUNWAY.headingRad);
  // Control tower glass room
  const twr = pt(36, -24, 0.0);
  mb.addBox(twr[0], twr[1] + 4.5, twr[2], 7.5, 9.0, 7.5, [0.95, 0.94, 0.91], 0.55, 0.0, -RUNWAY.headingRad);
  mb.addBox(twr[0], twr[1] + 10.2, twr[2], 8.6, 2.8, 8.6, [0.16, 0.36, 0.52], 0.18, 0.3, -RUNWAY.headingRad);
  mb.addBox(twr[0], twr[1] + 12.0, twr[2], 9.6, 0.8, 9.6, [0.95, 0.94, 0.91], 0.5, 0.0, -RUNWAY.headingRad);
  // Orange windsock pole
  const ws = pt(8, 17, 0);
  mb.addCylinder(ws[0], ws[1], ws[2], ws[0], ws[1] + 8, ws[2], 0.22, 0.16, 6, [0.9, 0.9, 0.9], 0.4, 0.2);
  mb.addCylinder(ws[0], ws[1] + 7.6, ws[2], ws[0] + 4.0, ws[1] + 7.1, ws[2] - 1.2, 0.65, 0.30, 8, [0.96, 0.36, 0.14], 0.5, 0);

  return mb.build();
}

function buildPropsAndVillageMesh() {
  const mb = new MeshBuilder();
  const rng = createRng(20261220);

  // 1. Iconic Red-and-White Striped Lighthouse on the rocky headland (132, h, -66)
  {
    const lx = 132, lz = -66;
    const ly = getTerrainHeight(lx, lz);
    // Stone plinth
    mb.addCylinder(lx, ly - 3, lz, lx, ly + 2.2, lz, 7.4, 6.4, 12, [0.68, 0.65, 0.60], 0.85, 0);
    // 5 alternating red and white tapered bands
    const bands = [
      { y0: 2.2, y1: 6.4, r0: 4.8, r1: 4.35, col: [0.96, 0.95, 0.93] },
      { y0: 6.4, y1: 10.6, r0: 4.35, r1: 3.9, col: [0.85, 0.20, 0.16] },
      { y0: 10.6, y1: 14.8, r0: 3.9, r1: 3.45, col: [0.96, 0.95, 0.93] },
      { y0: 14.8, y1: 19.0, r0: 3.45, r1: 3.0, col: [0.85, 0.20, 0.16] },
      { y0: 19.0, y1: 22.8, r0: 3.0, r1: 2.65, col: [0.96, 0.95, 0.93] },
    ];
    for (const b of bands) {
      mb.addCylinder(lx, ly + b.y0, lz, lx, ly + b.y1, lz, b.r0, b.r1, 14, b.col, 0.45, 0.04, false);
    }
    // Gallery deck & lantern room
    mb.addCylinder(lx, ly + 22.6, lz, lx, ly + 23.6, lz, 3.6, 3.6, 14, [0.22, 0.26, 0.30], 0.5, 0.2);
    mb.addCylinder(lx, ly + 23.6, lz, lx, ly + 26.8, lz, 2.35, 2.35, 12, [1.0, 0.92, 0.64], 0.18, 0.1, false);
    // Red cupola roof + finial
    mb.addCylinder(lx, ly + 26.8, lz, lx, ly + 30.2, lz, 2.8, 0.25, 12, [0.82, 0.18, 0.15], 0.35, 0.1);
    // Keeper cottage beside lighthouse
    mb.addBox(lx + 8.5, ly + 2.4, lz + 4.5, 8.2, 4.8, 6.2, [0.95, 0.93, 0.89], 0.6, 0, 0.25);
    mb.addBox(lx + 8.5, ly + 5.2, lz + 4.5, 9.0, 1.3, 7.0, [0.82, 0.35, 0.22], 0.65, 0, 0.25);
  }

  // 2. Coastal Mediterranean-Caribbean Village along the sunny harbor hillside
  const roofPalette = [
    [0.82, 0.36, 0.23],
    [0.88, 0.45, 0.27],
    [0.74, 0.30, 0.21],
    [0.90, 0.54, 0.31],
  ];
  const wallPalette = [
    [0.96, 0.94, 0.90],
    [0.95, 0.91, 0.84],
    [0.92, 0.94, 0.95],
    [0.97, 0.89, 0.81],
  ];
  const addVilla = (vx, vz, w, h, d, rot) => {
    const vy = getTerrainHeight(vx, vz);
    if (vy < 2.2 || vy > 34) return;
    const wall = wallPalette[Math.floor(rng() * wallPalette.length)];
    const roof = roofPalette[Math.floor(rng() * roofPalette.length)];
    // Foundation skirt so house always grounds solidly into sloped hillside
    mb.addBox(vx, vy - 1.4, vz, w * 1.04, 3.2, d * 1.04, [0.68, 0.64, 0.58], 0.85, 0, rot);
    // Main stucco body
    mb.addBox(vx, vy + h * 0.5, vz, w, h, d, wall, 0.62, 0, rot);
    // Pitched terracotta roof
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const xf = (x, y, z) => [vx + x * cs - z * sn, vy + y, vz + x * sn + z * cs];
    const hw = w * 0.58, hd = d * 0.58, rh = h + 2.2;
    const e0 = xf(-hw, h, hd), e1 = xf(hw, h, hd), e2 = xf(hw, h, -hd), e3 = xf(-hw, h, -hd);
    const r0 = xf(0, rh, hd * 0.68), r1 = xf(0, rh, -hd * 0.68);
    mb.addQuad(e0, e1, r0, r0, roof, 0.65, 0);
    mb.addQuad(e1, e2, r1, r0, roof, 0.65, 0);
    mb.addQuad(e2, e3, r1, r1, roof, 0.65, 0);
    mb.addQuad(e3, e0, r0, r1, roof, 0.65, 0);
    // Dark window accents on front/back
    const winCol = [0.16, 0.24, 0.34];
    mb.addBox(vx + Math.sin(rot) * (d * 0.51), vy + h * 0.58, vz + Math.cos(rot) * (d * 0.51), w * 0.52, h * 0.28, 0.35, winCol, 0.25, 0.15, rot);
  };

  for (let i = 0; i < 62; i++) {
    const vx = 142 + rng() * 140;
    const vz = -44 + rng() * 116;
    if (Math.hypot(vx - 132, vz + 66) < 22) continue;
    const rw = runwayLocalCoords(vx, vz);
    if (rw.along > -35 && rw.along < RUNWAY.length + 35 && Math.abs(rw.across) < 42) continue;
    const w = 6.2 + rng() * 5.8;
    const d = 5.4 + rng() * 4.8;
    const h = 4.2 + rng() * 4.2;
    addVilla(vx, vz, w, h, d, rng() * Math.PI);
  }

  // 3. Wooden Piers / Harbor Docks sticking out into the turquoise cove
  const piers = [
    { x: 108, z: -32, len: 22, rot: -2.45 },
    { x: 122, z: 18, len: 26, rot: -2.75 },
    { x: 96, z: -102, len: 24, rot: -2.2 },
    { x: -130, z: -96, len: 20, rot: 0.55 },
  ];
  for (const pr of piers) {
    const wood = [0.58, 0.42, 0.27];
    const post = [0.38, 0.27, 0.17];
    const dx = Math.cos(pr.rot), dz = Math.sin(pr.rot);
    const cx = pr.x + dx * pr.len * 0.5;
    const cz = pr.z + dz * pr.len * 0.5;
    mb.addBox(cx, 1.35, cz, pr.len, 0.45, 3.8, wood, 0.78, 0, -pr.rot);
    for (let t = 0.1; t <= 0.95; t += 0.28) {
      const px = pr.x + dx * pr.len * t;
      const pz = pr.z + dz * pr.len * t;
      mb.addCylinder(px - dz * 1.6, -2.5, pz + dx * 1.6, px - dz * 1.6, 2.0, pz + dx * 1.6, 0.25, 0.22, 6, post, 0.85, 0);
      mb.addCylinder(px + dz * 1.6, -2.5, pz - dx * 1.6, px + dz * 1.6, 2.0, pz - dx * 1.6, 0.25, 0.22, 6, post, 0.85, 0);
    }
  }

  // 4. Curved Coconut Palm Trees lining coasts, village, and West Lagoon Key
  const addPalm = (px, pz, scale) => {
    const py = getTerrainHeight(px, pz);
    if (py < 0.8 || py > 58) return;
    const lean = (rng() - 0.5) * 3.2 * scale;
    const leanZ = (rng() - 0.5) * 3.2 * scale;
    const h = (8.5 + rng() * 4.5) * scale;
    const trunkCol = [0.54, 0.39, 0.24];
    const mid = [px + lean * 0.45, py + h * 0.52, pz + leanZ * 0.45];
    const top = [px + lean, py + h, pz + leanZ];
    mb.addCylinder(px, py - 0.6, pz, mid[0], mid[1], mid[2], 0.58 * scale, 0.40 * scale, 6, trunkCol, 0.85, 0, false);
    mb.addCylinder(mid[0], mid[1], mid[2], top[0], top[1], top[2], 0.40 * scale, 0.26 * scale, 6, trunkCol, 0.85, 0, false);
    // 6 graceful arched palm fronds
    const frondCol = [
      lerp(0.18, 0.34, rng()),
      lerp(0.56, 0.76, rng()),
      lerp(0.14, 0.24, rng()),
    ];
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2 + rng() * 0.4;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = (4.2 + rng() * 1.5) * scale;
      const w = 1.25 * scale;
      const p0 = top;
      const p1 = [top[0] + ca * len * 0.55 - sa * w, top[1] + 0.9 * scale, top[2] + sa * len * 0.55 + ca * w];
      const p2 = [top[0] + ca * len * 0.55 + sa * w, top[1] + 0.9 * scale, top[2] + sa * len * 0.55 - ca * w];
      const pTip = [top[0] + ca * len, top[1] - 1.4 * scale, top[2] + sa * len];
      mb.addTri(p0, p1, pTip, frondCol, 0.68, 0);
      mb.addTri(p0, pTip, p2, frondCol, 0.68, 0);
    }
  };

  for (let i = 0; i < 240; i++) {
    const px = -430 + rng() * 880;
    const pz = -460 + rng() * 680;
    const rw = runwayLocalCoords(px, pz);
    if (rw.along > -26 && rw.along < RUNWAY.length + 26 && Math.abs(rw.across) < 28) continue;
    if (Math.hypot(px - 132, pz + 66) < 12) continue;
    const h = getTerrainHeight(px, pz);
    if (h > 1.2 && h < 54) {
      addPalm(px, pz, 0.85 + rng() * 0.45);
    }
  }

  // 5. Layered Stylized Tropical Canopy Trees on ridges & hillsides (multi-crown + trunk)
  for (let i = 0; i < 210; i++) {
    const tx = -420 + rng() * 860;
    const tz = -520 + rng() * 720;
    const rw = runwayLocalCoords(tx, tz);
    if (rw.along > -28 && rw.along < RUNWAY.length + 28 && Math.abs(rw.across) < 32) continue;
    const h = getTerrainHeight(tx, tz);
    if (h > 6 && h < 88) {
      const r = 3.0 + rng() * 3.4;
      const trunkH = r * 0.9;
      mb.addCylinder(tx, h - 0.5, tz, tx, h + trunkH, tz, r * 0.18, r * 0.12, 5, [0.46, 0.34, 0.22], 0.85, 0, false);
      const col1 = [lerp(0.16, 0.30, rng()), lerp(0.50, 0.72, rng()), lerp(0.14, 0.24, rng())];
      const col2 = [col1[0] * 1.12, Math.min(0.84, col1[1] * 1.12), col1[2] * 1.05];
      mb.addSphere(tx, h + trunkH + r * 0.45, tz, r * 1.05, r * 0.72, r * 1.05, 5, 7, col1, 0.80, 0);
      mb.addSphere(tx + r * 0.55, h + trunkH + r * 0.22, tz - r * 0.35, r * 0.72, r * 0.54, r * 0.72, 5, 6, col2, 0.80, 0);
      mb.addSphere(tx - r * 0.48, h + trunkH + r * 0.18, tz + r * 0.42, r * 0.68, r * 0.50, r * 0.68, 5, 6, col1, 0.80, 0);
    }
  }

  return mb.build();
}

function buildCloudMesh() {
  const mb = new MeshBuilder();
  const rng = createRng(4099);
  const puffOffsets = [
    [0, 0, 0, 1.0, 0.66, 0.85],
    [-0.95, -0.15, 0.1, 0.76, 0.52, 0.68],
    [0.98, -0.12, -0.08, 0.80, 0.56, 0.70],
    [0.32, 0.36, 0.18, 0.68, 0.54, 0.64],
    [-0.42, 0.28, -0.22, 0.62, 0.48, 0.58],
    [0.1, -0.25, 0.45, 0.68, 0.42, 0.60],
  ];
  const shadeCloud = (_p, n) => {
    const up = clamp(n[1] * 0.5 + 0.5, 0, 1);
    return [
      lerp(0.86, 1.0, up),
      lerp(0.92, 1.0, up),
      lerp(0.98, 1.0, up),
    ];
  };
  for (const [ox, oy, oz, rx, ry, rz] of puffOffsets) {
    const jx = (rng() - 0.5) * 0.15;
    mb.addSphere(ox * 18 + jx, oy * 14, oz * 15, rx * 17, ry * 14, rz * 15, 8, 12, [1, 1, 1], 0.94, 0, shadeCloud);
  }
  return mb.build();
}

function buildSailboatMesh() {
  const mb = new MeshBuilder();
  // Crisp white fiberglass yacht hull
  const hull = [0.96, 0.97, 0.98];
  const deck = [0.76, 0.56, 0.36];
  const stripe = [0.10, 0.44, 0.72];
  mb.addBox(0, 0.7, 0, 2.8, 1.2, 8.6, hull, 0.32, 0.05);
  // Tapered bow
  mb.addTri([-1.4, 1.3, -4.3], [1.4, 1.3, -4.3], [0, 1.45, -7.2], deck, 0.5, 0);
  mb.addTri([-1.4, 0.1, -4.3], [0, 1.45, -7.2], [-1.4, 1.3, -4.3], hull, 0.3, 0);
  mb.addTri([1.4, 1.3, -4.3], [0, 1.45, -7.2], [1.4, 0.1, -4.3], hull, 0.3, 0);
  mb.addBox(0, 1.4, 0.5, 2.1, 0.5, 4.2, stripe, 0.35, 0.05);
  // Mast
  mb.addCylinder(0, 1.2, -0.8, 0, 11.4, -0.8, 0.12, 0.08, 6, [0.85, 0.88, 0.90], 0.3, 0.4);
  // Crisp sunlit mainsail + jib (double-sided)
  const sail = [0.99, 0.98, 0.94];
  mb.addTri([0, 2.4, -0.6], [0.55, 5.2, 1.8], [0, 11.1, -0.7], sail, 0.72, 0);
  mb.addTri([0, 2.4, -0.6], [0, 2.4, 4.0], [0.55, 5.2, 1.8], sail, 0.72, 0);
  mb.addTri([0, 2.2, -1.1], [0, 10.2, -1.0], [-0.35, 2.3, -6.2], [0.96, 0.97, 0.99], 0.72, 0);
  // Bright upward-facing (+Y normal) sunlit foam wake trailing stern
  mb.addTri([-0.85, 0.22, 4.4], [0, 0.20, 15.8], [0.85, 0.22, 4.4], [0.96, 0.99, 1.0], 0.85, 0);
  return mb.build();
}

function buildSpeedboatMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0.65, 0, 2.5, 0.95, 6.2, [0.97, 0.97, 0.98], 0.25, 0.08);
  mb.addBox(0, 1.25, 0.4, 1.9, 0.5, 2.4, [0.92, 0.32, 0.16], 0.25, 0.08);
  mb.addTri([-1.25, 1.1, -3.1], [1.25, 1.1, -3.1], [0, 1.2, -5.8], [0.95, 0.95, 0.97], 0.25, 0.08);
  // Bright upward-facing (+Y normal) frothy foaming V-wake
  mb.addTri([-1.1, 0.22, 3.1], [-4.6, 0.20, 24.0], [1.1, 0.22, 3.1], [0.96, 0.99, 1.0], 0.85, 0);
  mb.addTri([1.1, 0.22, 3.1], [-4.6, 0.20, 24.0], [4.6, 0.20, 24.0], [0.96, 0.99, 1.0], 0.85, 0);
  return mb.build();
}

function buildBirdMesh() {
  const mb = new MeshBuilder();
  const white = [0.98, 0.99, 1.0];
  const tip = [0.24, 0.30, 0.38];
  // Body
  mb.addBox(0, 0, 0, 0.35, 0.25, 1.4, white, 0.65, 0);
  // Swept gull wings
  mb.addTri([-0.15, 0.04, -0.35], [-2.0, 0.45, 0.15], [-0.15, 0.04, 0.35], white, 0.65, 0);
  mb.addTri([-2.0, 0.45, 0.15], [-3.1, 0.22, 0.55], [-1.7, 0.35, 0.35], tip, 0.65, 0);
  mb.addTri([0.15, 0.04, -0.35], [0.15, 0.04, 0.35], [2.0, 0.45, 0.15], white, 0.65, 0);
  mb.addTri([2.0, 0.45, 0.15], [1.7, 0.35, 0.35], [3.1, 0.22, 0.55], tip, 0.65, 0);
  return mb.build();
}

function buildGateRingMesh() {
  const mb = new MeshBuilder();
  // Rich 24k sculpted metallic golden rally ring
  mb.addTorus(14.2, 1.95, 48, 18, (_u, v) => {
    const rim = Math.cos(v) * 0.5 + 0.5;
    return [
      lerp(0.76, 1.0, rim),
      lerp(0.42, 0.72, rim),
      lerp(0.02, 0.10, rim),
    ];
  }, 0.15, 0.92);

  // Inner bright chamfered chevron accents at 4 cardinal points
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r = 12.1;
    mb.addBox(ca * r, sa * r, 0, 1.4, 1.4, 2.4, [1.0, 0.88, 0.36], 0.14, 0.65, 0);
  }
  return mb.build();
}

function buildThermalRibbonMesh() {
  const mb = new MeshBuilder();
  const turns = 2.6;
  const segs = 46;
  const height = 105;
  const rad = 22;
  const bandW = 2.4;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const a0 = t0 * turns * Math.PI * 2;
    const a1 = t1 * turns * Math.PI * 2;
    const r0 = rad * (0.82 + t0 * 0.35);
    const r1 = rad * (0.82 + t1 * 0.35);
    const y0 = t0 * height;
    const y1 = t1 * height;
    const p00 = [Math.cos(a0) * r0, y0, Math.sin(a0) * r0];
    const p01 = [Math.cos(a0) * r0, y0 + bandW, Math.sin(a0) * r0];
    const p10 = [Math.cos(a1) * r1, y1, Math.sin(a1) * r1];
    const p11 = [Math.cos(a1) * r1, y1 + bandW, Math.sin(a1) * r1];
    const col = [lerp(0.45, 0.95, t0), lerp(0.92, 0.98, t0), lerp(1.0, 0.72, t0)];
    mb.addQuad(p00, p10, p11, p01, col, 0.25, 0.1);
  }
  return mb.build();
}

// Route presets: 9 golden gates + thermals + start pose + wind.
export const ROUTES = {
  rally: {
    id: 'rally',
    name: 'CORAL KEYS',
    fullName: 'Coral Loop Grand Rally',
    windKt: 2,
    windVec: [1.1, 0, -0.8],
    distNm: '3.4 NM',
    startPos: [-74, 44, 110],
    startYaw: 0.42, // North-Northeast toward the harbor gate chain
    startPitch: -0.02,
    startRoll: 0.18,
    gates: [
      { pos: [-26, 44, 34] },
      { pos: [14, 46, -26] },
      { pos: [54, 48, -88] },
      { pos: [74, 56, -166] },
      { pos: [26, 72, -268] },
      { pos: [-82, 78, -328] },
      { pos: [-186, 62, -230] },
      { pos: [-136, 46, -124] },
      { pos: [-10, 30, -114] }, // Lines up cleanly toward Runway 09 threshold!
    ],
    thermals: [
      { pos: [6, 4, -18], radius: 48, height: 130, liftFpm: 940 },
      { pos: [-68, 4, -304], radius: 48, height: 145, liftFpm: 1020 },
      { pos: [-168, 4, -172], radius: 44, height: 125, liftFpm: 880 },
      { pos: [188, 12, -310], radius: 50, height: 155, liftFpm: 960 },
    ],
  },
  sprint: {
    id: 'sprint',
    name: 'LIGHTHOUSE SPRINT',
    fullName: 'Lighthouse Bay Sprint',
    windKt: 8,
    windVec: [4.2, 0, 2.8],
    distNm: '2.8 NM',
    startPos: [-58, 36, 98],
    startYaw: 0.48,
    startPitch: -0.03,
    startRoll: 0.24,
    gates: [
      { pos: [-12, 34, 24] },
      { pos: [38, 32, -34] },
      { pos: [88, 38, -82] },
      { pos: [78, 48, -158] },
      { pos: [-12, 54, -224] },
      { pos: [-112, 46, -214] },
      { pos: [-144, 38, -116] },
      { pos: [-62, 32, -96] },
      { pos: [22, 24, -130] },
    ],
    thermals: [
      { pos: [48, 4, -48], radius: 42, height: 115, liftFpm: 980 },
      { pos: [-96, 4, -218], radius: 46, height: 130, liftFpm: 920 },
      { pos: [-78, 4, -98], radius: 40, height: 115, liftFpm: 860 },
    ],
  },
  free: {
    id: 'free',
    name: 'FREE FLIGHT',
    fullName: 'Archipelago Free Flight',
    windKt: 3,
    windVec: [1.5, 0, -1.0],
    distNm: 'OPEN',
    startPos: [-65, 58, 105],
    startYaw: 0.40,
    startPitch: 0.0,
    startRoll: 0.0,
    gates: [
      { pos: [-18, 48, 22] },
      { pos: [32, 52, -52] },
      { pos: [68, 56, -134] },
      { pos: [-20, 74, -270] },
      { pos: [-168, 66, -220] },
      { pos: [-118, 46, -108] },
      { pos: [12, 32, -124] },
      { pos: [148, 50, -34] },
      { pos: [40, 44, 52] },
    ],
    thermals: [
      { pos: [30, 4, -46], radius: 46, height: 130, liftFpm: 940 },
      { pos: [-124, 4, -184], radius: 48, height: 140, liftFpm: 980 },
      { pos: [170, 10, -295], radius: 52, height: 160, liftFpm: 1050 },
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
  const thermalMesh = renderer.uploadMesh(buildThermalRibbonMesh());

  // Clouds arranged across the bright Caribbean sky dome
  const rng = createRng(8842);
  const clouds = [];
  const heroClouds = [
    [-340, 145, -240, 2.2],
    [-190, 165, -420, 2.5],
    [-40, 180, -490, 2.4],
    [140, 195, -540, 2.9],
    [350, 175, -460, 2.6],
    [520, 160, -280, 2.3],
    [-460, 155, -80, 2.4],
    [420, 190, 40, 2.1],
  ];
  for (const [x, y, z, sc] of heroClouds) {
    clouds.push({ x, y, z, scale: sc, speed: 1.4 + rng() * 1.4, rot: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const dist = 620 + rng() * 440;
    clouds.push({
      x: Math.cos(a) * dist,
      y: 165 + rng() * 95,
      z: Math.sin(a) * dist - 140,
      scale: 2.0 + rng() * 1.6,
      speed: 1.2 + rng() * 1.8,
      rot: rng() * Math.PI * 2,
    });
  }

  // Animated sailboats and speedboats cruising the turquoise bay
  const boats = [
    { cx: -66, cz: -44, rx: 32, rz: 20, phase: 0.4, speed: 0.08, type: 'sail' },
    { cx: -28, cz: -84, rx: 28, rz: 24, phase: 1.7, speed: 0.07, type: 'sail' },
    { cx: 44, cz: -28, rx: 22, rz: 26, phase: 2.8, speed: 0.09, type: 'sail' },
    { cx: 22, cz: -124, rx: 30, rz: 18, phase: 4.1, speed: 0.06, type: 'sail' },
    { cx: -112, cz: -46, rx: 24, rz: 22, phase: 5.2, speed: 0.08, type: 'sail' },
    { cx: 74, cz: 36, rx: 18, rz: 24, phase: 0.9, speed: 0.07, type: 'sail' },
    { cx: -4, cz: 16, rx: 42, rz: 30, phase: 1.1, speed: 0.26, type: 'speed' },
    { cx: 48, cz: -96, rx: 36, rz: 24, phase: 3.6, speed: 0.24, type: 'speed' },
  ];

  // Soaring coastal gulls
  const birds = [];
  for (let i = 0; i < 18; i++) {
    birds.push({
      cx: -60 + rng() * 240,
      cy: 42 + rng() * 58,
      cz: -220 + rng() * 240,
      r: 24 + rng() * 44,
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

      // Fluffy bright sunlit cumulus clouds
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const cx = ((c.x + time * c.speed + 1100) % 2200) - 1100;
        const m = m4Mul(m4Mul(m4Translate(cx, c.y, c.z), m4RotateY(c.rot)), m4Scale(c.scale, c.scale, c.scale));
        r.drawMesh(cloudMesh, m, { emissive: [0.22, 0.24, 0.27] });
      }

      // Sailboats & speedboats with gentle wave bobbing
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

      // Soaring seabirds
      for (let i = 0; i < birds.length; i++) {
        const bd = birds[i];
        const a = bd.phase + time * bd.speed;
        const x = bd.cx + Math.cos(a) * bd.r;
        const z = bd.cz + Math.sin(a) * bd.r;
        const y = bd.cy + Math.sin(time * 1.4 + bd.phase) * 2.8;
        const yaw = Math.atan2(-Math.sin(a), -Math.cos(a));
        const flap = 0.72 + Math.sin(time * bd.flapSpeed + bd.phase) * 0.35;
        const m = m4Mul(m4Mul(m4Translate(x, y, z), m4RotateY(-yaw)), m4Scale(1.1, flap, 1.1));
        r.drawMesh(birdMesh, m, { doubleSided: true });
      }

      // Golden rally gate rings + glowing sparkles
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.cleared) continue;
        const isCurrent = i === activeGateIdx;
        const isUpcoming = i > activeGateIdx && i <= activeGateIdx + 3;
        const pulse = isCurrent ? 1 + Math.sin(time * 4.2) * 0.03 : 1;
        const baseM = m4FromBasis(g.pos, g.right, g.up, g.forward);
        const spin = m4RotateY(0);
        const m = m4Mul(m4Mul(baseM, spin), m4Scale(pulse, pulse, pulse));
        const emissive = isCurrent
          ? [0.24, 0.13, 0.0]
          : isUpcoming
            ? [0.14, 0.07, 0.0]
            : [0.06, 0.03, 0.0];
        const alpha = isCurrent ? 1.0 : isUpcoming ? 0.96 : 0.72;
        r.drawMesh(gateMesh, m, { emissive, alpha });

        // Emit golden floating sparkles around current + next 2 rings
        if (isCurrent || isUpcoming) {
          const count = isCurrent ? 18 : 10;
          for (let s = 0; s < count; s++) {
            const ang = (s / count) * Math.PI * 2 + time * (isCurrent ? 0.9 : 0.45);
            const rad = 14.5 + Math.sin(time * 2.8 + s * 1.7) * 3.8;
            const drift = Math.cos(time * 2.1 + s * 2.3) * 3.2;
            const p = v3Add(
              v3Add(g.pos, v3Scale(g.right, Math.cos(ang) * rad)),
              v3Add(v3Scale(g.up, Math.sin(ang) * rad), v3Scale(g.forward, drift)),
            );
            r.pushParticle(p, 1.0, 0.78, 0.20, isCurrent ? 0.88 : 0.56, isCurrent ? 2.1 : 1.5);
          }
        }
      }

      // Thermal updraft ribbons & rising cyan-gold lift particles
      for (let i = 0; i < thermals.length; i++) {
        const th = thermals[i];
        const spinM = m4Mul(m4Translate(th.pos[0], th.pos[1], th.pos[2]), m4RotateY(time * 0.75 + i));
        r.drawMesh(thermalMesh, spinM, {
          emissive: [0.16, 0.42, 0.48],
          alpha: 0.26,
          doubleSided: true,
          noDepthWrite: true,
        });
        for (let k = 0; k < 14; k++) {
          const frac = ((time * 0.22 + k / 14 + i * 0.17) % 1);
          const ang = frac * Math.PI * 6 + i * 1.3;
          const rad = th.radius * (0.35 + frac * 0.45);
          const p = [
            th.pos[0] + Math.cos(ang) * rad,
            th.pos[1] + frac * th.height,
            th.pos[2] + Math.sin(ang) * rad,
          ];
          const fade = Math.sin(frac * Math.PI);
          r.pushParticle(p, 0.42, 0.94, 1.0, fade * 0.72, 2.2);
        }
      }
    },
  };
}
