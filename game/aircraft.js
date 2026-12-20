// Golden-Hour v2 Aerobatic Aircraft, Pilot-in-Canopy Geometry, Sweeping Contrail Ribbons,
// Holographic Ghost Rival Fleet Racing the Gate Chain, and Full Flight Physics.

import {
  DEG,
  MeshBuilder,
  clamp,
  damp,
  lerp,
  m4FromBasis,
  m4Mul,
  m4RotateZ,
  v3Add,
  v3Cross,
  v3Lerp,
  v3Norm,
  v3Scale,
  v3Sub,
  wrapAngle,
} from './math.js';
import { RUNWAY, getTerrainHeight, runwayLocalCoords } from './world.js';

const LACQUER_RED = [0.88, 0.09, 0.01];
const LACQUER_DEEP = [0.58, 0.05, 0.01];
const WHITE = [0.98, 0.97, 0.96];
const DARK_METAL = [0.14, 0.17, 0.21];
const CHROME = [0.88, 0.90, 0.94];
const YELLOW_TIP = [1.0, 0.84, 0.18];
const FLIGHT_SUIT = [0.88, 0.34, 0.08];

// Opaque fuselage, wings, tail, gear, cockpit tub & seated helmeted pilot.
function buildAirframeMesh() {
  const mb = new MeshBuilder();

  // 1. Sleek high-segment lofted aerobatic fuselage (-4.25 nose to +4.35 tail)
  const stations = [
    { z: -4.25, rx: 0.35, ry: 0.35, yOff: 0.00 },
    { z: -3.65, rx: 0.68, ry: 0.64, yOff: 0.02 },
    { z: -2.55, rx: 0.82, ry: 0.78, yOff: 0.06 },
    { z: -1.10, rx: 0.86, ry: 0.84, yOff: 0.08 },
    { z:  0.45, rx: 0.78, ry: 0.76, yOff: 0.06 },
    { z:  1.95, rx: 0.56, ry: 0.58, yOff: 0.06 },
    { z:  3.40, rx: 0.32, ry: 0.36, yOff: 0.08 },
    { z:  4.35, rx: 0.14, ry: 0.20, yOff: 0.10 },
  ];
  const radialSegs = 22;

  const ringPoints = (st) => {
    const pts = [];
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ry = sa < 0 ? st.ry * 0.86 : st.ry;
      pts.push({
        p: [ca * st.rx, st.yOff + sa * ry, st.z],
        n: v3Norm([ca / st.rx, sa / ry, 0.04]),
        a,
      });
    }
    return pts;
  };

  for (let s = 0; s < stations.length - 1; s++) {
    const r0 = ringPoints(stations[s]);
    const r1 = ringPoints(stations[s + 1]);
    const zMid = (stations[s].z + stations[s + 1].z) * 0.5;
    for (let i = 0; i < radialSegs; i++) {
      const a = r0[i], b = r0[i + 1], c = r1[i + 1], d = r1[i];
      const ang = (a.a + b.a) * 0.5;
      const sideSin = Math.sin(ang);
      const stripeCenter = -0.14 + (zMid + 3.0) * 0.078;
      const isSideStripe = Math.abs(Math.cos(ang)) > 0.68 && Math.abs(sideSin - stripeCenter) < 0.17 && zMid > -3.5 && zMid < 3.4;
      const isBelly = sideSin < -0.58;
      const col = isSideStripe ? WHITE : isBelly ? LACQUER_DEEP : LACQUER_RED;
      const rough = isSideStripe ? 0.14 : 0.12;
      const base = mb.verts.length / 11;
      mb.addVertex(a.p, a.n, col, rough, 0.18);
      mb.addVertex(b.p, b.n, col, rough, 0.18);
      mb.addVertex(c.p, c.n, col, rough, 0.18);
      mb.addVertex(d.p, d.n, col, rough, 0.18);
      mb.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  // Cowling intake & exhaust detail
  mb.addCylinder(0, 0, -4.22, 0, 0, -4.40, 0.35, 0.28, 16, DARK_METAL, 0.28, 0.55);
  mb.addBox(0, -0.45, -3.55, 0.50, 0.24, 0.68, DARK_METAL, 0.35, 0.4);
  for (const s of [-1, 1]) {
    mb.addCylinder(s * 0.66, -0.22, -3.30, s * 0.78, -0.32, -2.95, 0.06, 0.05, 8, CHROME, 0.22, 0.8);
  }

  // 2. Sculpted Open Cockpit Frame + Seated Pilot with Crisp White Helmet & Dark Visor!
  mb.addBox(0, 0.56, -0.52, 0.92, 0.26, 1.85, DARK_METAL, 0.7, 0.1); // Cockpit coaming tub
  mb.addBox(0, 0.84, -1.62, 1.04, 0.08, 0.09, DARK_METAL, 0.26, 0.45); // Front windscreen bow
  mb.addBox(0, 1.24, -0.52, 0.98, 0.07, 0.08, DARK_METAL, 0.26, 0.45); // Rollover arch bow
  // Pilot seatback & headrest
  mb.addBox(0, 0.88, 0.04, 0.46, 0.62, 0.16, DARK_METAL, 0.72, 0);
  // Pilot flight-suit torso & shoulders
  mb.addSphere(0, 0.86, -0.36, 0.34, 0.32, 0.24, 8, 10, FLIGHT_SUIT, 0.65, 0);
  // Pilot crisp white aero helmet + glossy dark sunglasses visor
  mb.addSphere(0, 1.18, -0.40, 0.23, 0.24, 0.25, 10, 14, WHITE, 0.16, 0.12);
  mb.addSphere(0, 1.19, -0.56, 0.19, 0.11, 0.13, 8, 10, [0.06, 0.10, 0.16], 0.08, 0.55);
  // Control stick grip & glare instrument dash ahead of pilot
  mb.addBox(0, 0.88, -1.26, 0.72, 0.24, 0.34, DARK_METAL, 0.55, 0.15);

  // 3. Long Tapered Aerobatic Low Wings with Swept White Wingtip Stripes & Accents
  const addWingHalf = (side) => {
    const spans = [
      { x: 0.66, zLead: -1.72, zTrail: 0.46, thick: 0.26, y: -0.14 },
      { x: 2.25, zLead: -1.48, zTrail: 0.32, thick: 0.21, y: -0.06 },
      { x: 3.65, zLead: -1.25, zTrail: 0.21, thick: 0.16, y: 0.02 },
      { x: 4.85, zLead: -1.04, zTrail: 0.12, thick: 0.12, y: 0.09 },
      { x: 5.75, zLead: -0.82, zTrail: 0.04, thick: 0.08, y: 0.15 },
    ];
    for (let i = 0; i < spans.length - 1; i++) {
      const s0 = spans[i], s1 = spans[i + 1];
      const x0 = s0.x * side, x1 = s1.x * side;
      const strips = [
        { t0: 0.0, t1: 0.34, col: i === 2 ? WHITE : LACQUER_RED },
        { t0: 0.34, t1: 0.56, col: i >= 2 ? WHITE : LACQUER_RED },
        { t0: 0.56, t1: 0.86, col: LACQUER_RED },
        { t0: 0.86, t1: 1.0, col: i === 3 ? WHITE : LACQUER_DEEP }, // Aileron panel line contrast
      ];
      for (const st of strips) {
        const z0a = lerp(s0.zLead, s0.zTrail, st.t0);
        const z0b = lerp(s0.zLead, s0.zTrail, st.t1);
        const z1a = lerp(s1.zLead, s1.zTrail, st.t0);
        const z1b = lerp(s1.zLead, s1.zTrail, st.t1);
        const h0a = s0.thick * Math.sin(clamp(st.t0, 0.06, 0.94) * Math.PI);
        const h0b = s0.thick * Math.sin(clamp(st.t1, 0.06, 0.94) * Math.PI);
        const h1a = s1.thick * Math.sin(clamp(st.t0, 0.06, 0.94) * Math.PI);
        const h1b = s1.thick * Math.sin(clamp(st.t1, 0.06, 0.94) * Math.PI);

        const top0a = [x0, s0.y + h0a, z0a], top0b = [x0, s0.y + h0b, z0b];
        const top1a = [x1, s1.y + h1a, z1a], top1b = [x1, s1.y + h1b, z1b];
        const bot0a = [x0, s0.y - h0a * 0.45, z0a], bot0b = [x0, s0.y - h0b * 0.45, z0b];
        const bot1a = [x1, s1.y - h1a * 0.45, z1a], bot1b = [x1, s1.y - h1b * 0.45, z1b];

        if (side > 0) {
          mb.addQuad(top0a, top0b, top1b, top1a, st.col, 0.13, 0.16);
          mb.addQuad(bot0a, bot1a, bot1b, bot0b, LACQUER_DEEP, 0.2, 0.1);
        } else {
          mb.addQuad(top0a, top1a, top1b, top0b, st.col, 0.13, 0.16);
          mb.addQuad(bot0a, bot0b, bot1b, bot1a, LACQUER_DEEP, 0.2, 0.1);
        }
      }
      const le0 = [x0, s0.y, s0.zLead], le1 = [x1, s1.y, s1.zLead];
      const top0 = [x0, s0.y + s0.thick * 0.35, lerp(s0.zLead, s0.zTrail, 0.08)];
      const top1 = [x1, s1.y + s1.thick * 0.35, lerp(s1.zLead, s1.zTrail, 0.08)];
      if (side > 0) mb.addQuad(le0, top0, top1, le1, LACQUER_RED, 0.13, 0.16);
      else mb.addQuad(le0, le1, top1, top0, LACQUER_RED, 0.13, 0.16);
    }
    const tipCol = side < 0 ? [1.0, 0.16, 0.12] : [0.20, 0.98, 0.48];
    mb.addSphere(5.78 * side, 0.16, -0.44, 0.18, 0.11, 0.48, 6, 8, LACQUER_RED, 0.14, 0.16);
    mb.addSphere(5.88 * side, 0.17, -0.68, 0.10, 0.10, 0.14, 6, 8, tipCol, 0.12, 0.25);
  };
  addWingHalf(1);
  addWingHalf(-1);

  // 4. Horizontal Stabilizers + Elevators
  for (const side of [-1, 1]) {
    const x0 = 0.22 * side, x1 = 2.02 * side;
    const t0 = [x0, 0.18, 2.80], t1 = [x0, 0.16, 3.96], t2 = [x1, 0.16, 3.78], t3 = [x1, 0.18, 3.10];
    const b0 = [x0, 0.06, 2.80], b1 = [x0, 0.08, 3.96], b2 = [x1, 0.08, 3.78], b3 = [x1, 0.06, 3.10];
    if (side > 0) {
      mb.addQuad(t0, t1, t2, t3, LACQUER_RED, 0.14, 0.14);
      mb.addQuad(b0, b3, b2, b1, LACQUER_DEEP, 0.22, 0.1);
    } else {
      mb.addQuad(t0, t3, t2, t1, LACQUER_RED, 0.14, 0.14);
      mb.addQuad(b0, b1, b2, b3, LACQUER_DEEP, 0.22, 0.1);
    }
    mb.addQuad(t0, t3, b3, b0, LACQUER_RED, 0.14, 0.14);
    mb.addQuad(t1, b1, b2, t2, WHITE, 0.18, 0.1);
  }

  // 5. Swept Vertical Fin & Rudder
  {
    const w = 0.09;
    const p0 = [0, 0.22, 2.45], p1 = [0, 0.20, 4.18], p2 = [0, 1.94, 4.04], p3 = [0, 1.76, 3.36];
    for (const s of [-1, 1]) {
      const a = [s * w, p0[1], p0[2]], b = [s * w * 0.7, p1[1], p1[2]];
      const c = [s * w * 0.5, p2[1], p2[2]], d = [s * w * 0.6, p3[1], p3[2]];
      if (s > 0) mb.addQuad(a, b, c, d, LACQUER_RED, 0.14, 0.16);
      else mb.addQuad(a, d, c, b, LACQUER_RED, 0.14, 0.16);
    }
    mb.addBox(0, 1.18, 3.88, 0.18, 0.94, 0.34, WHITE, 0.16, 0.12);
    mb.addSphere(0, 1.84, 3.70, 0.08, 0.12, 0.38, 6, 8, LACQUER_RED, 0.14, 0.14);
  }

  // 6. Fixed Landing Gear Struts & Red/White Wheel Spats
  for (const side of [-1, 1]) {
    mb.addCylinder(side * 0.55, -0.35, -1.25, side * 1.42, -1.28, -1.32, 0.09, 0.06, 8, WHITE, 0.2, 0.2);
    mb.addSphere(side * 1.46, -1.36, -1.32, 0.20, 0.25, 0.66, 8, 12, LACQUER_RED, 0.14, 0.16);
    mb.addSphere(side * 1.46, -1.36, -1.54, 0.21, 0.16, 0.22, 6, 8, WHITE, 0.16, 0.12);
    mb.addCylinder(side * 1.46, -1.56, -1.32, side * 1.46, -1.48, -1.32, 0.21, 0.21, 10, DARK_METAL, 0.8, 0);
  }
  mb.addCylinder(0, -0.04, 3.92, 0, -0.38, 4.10, 0.04, 0.03, 6, DARK_METAL, 0.5, 0.4);
  mb.addSphere(0, -0.44, 4.12, 0.08, 0.12, 0.12, 6, 8, DARK_METAL, 0.85, 0);

  return mb.build();
}

// Translucent glossy glass bubble canopy dome rendered over the seated pilot!
function buildCanopyGlassMesh() {
  const mb = new MeshBuilder();
  mb.addSphere(0, 0.94, -0.56, 0.62, 0.58, 1.82, 14, 20, [0.14, 0.24, 0.34], 0.06, 0.5);
  return mb.build();
}

function buildPropellerMesh() {
  const mb = new MeshBuilder();
  mb.addCylinder(0, 0, -4.26, 0, 0, -4.98, 0.36, 0.03, 14, CHROME, 0.10, 0.92);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const px = -sa, py = ca;
    const z = -4.46;
    const rIn = 0.28, rMid = 1.32, rTip = 1.60;
    const w = 0.14;
    const p0 = [ca * rIn - px * w * 0.6, sa * rIn - py * w * 0.6, z];
    const p1 = [ca * rIn + px * w * 0.6, sa * rIn + py * w * 0.6, z + 0.05];
    const p2 = [ca * rMid + px * w, sa * rMid + py * w, z + 0.04];
    const p3 = [ca * rMid - px * w, sa * rMid - py * w, z - 0.03];
    const t2 = [ca * rTip + px * w * 0.6, sa * rTip + py * w * 0.6, z + 0.02];
    const t3 = [ca * rTip - px * w * 0.6, sa * rTip - py * w * 0.6, z - 0.02];
    mb.addQuad(p0, p1, p2, p3, DARK_METAL, 0.24, 0.35);
    mb.addQuad(p3, p2, t2, t3, YELLOW_TIP, 0.24, 0.1);
  }
  return mb.build();
}

function buildPropDiscMesh() {
  const mb = new MeshBuilder();
  const segs = 30, r = 1.62, z = -4.49;
  const center = mb.addVertex([0, 0, z], [0, 0, -1], [0.95, 0.84, 0.72], 0.2, 0.2);
  const ring = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring.push(mb.addVertex([Math.cos(a) * r, Math.sin(a) * r, z], [0, 0, -1], [1.0, 0.88, 0.74], 0.2, 0.1));
  }
  for (let i = 0; i < segs; i++) mb.indices.push(center, ring[i], ring[i + 1]);
  return mb.build();
}

// Helper to push a smooth tapered 3D ribbon strip from an array of centerline/edge samples.
function emitRibbonTrail(renderer, points, colorRGB, maxAlpha, baseWidth) {
  if (points.length < 2) return;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const t0 = i / (points.length - 1);
    const t1 = (i + 1) / (points.length - 1);
    const w0 = baseWidth * (0.35 + t0 * 1.15);
    const w1 = baseWidth * (0.35 + t1 * 1.15);
    const a0 = maxAlpha * Math.pow(t0, 1.35) * (1 - Math.pow(t0, 6) * 0.35);
    const a1 = maxAlpha * Math.pow(t1, 1.35) * (1 - Math.pow(t1, 6) * 0.35);

    const p0 = v3Add(a.pos, v3Scale(a.side, -w0));
    const p1 = v3Add(a.pos, v3Scale(a.side, w0));
    const p2 = v3Add(b.pos, v3Scale(b.side, w1));
    const p3 = v3Add(b.pos, v3Scale(b.side, -w1));

    renderer.pushRibbonQuad(
      p0, p1, p2, p3,
      [colorRGB[0], colorRGB[1], colorRGB[2], a0],
      [colorRGB[0], colorRGB[1], colorRGB[2], a1],
    );
  }
}

// Translucent Holographic Cyan Ghost Rival Plane racing through the golden gate chain!
export class GhostRivalFleet {
  constructor(airframeMesh) {
    this.mesh = airframeMesh;
    this.rivals = [
      { progress: 1.72, speed: 0.18, rollWave: 0.45, leftRibbon: [], rightRibbon: [], pos: [0, 40, 0] },
      { progress: 2.78, speed: 0.175, rollWave: -0.35, leftRibbon: [], rightRibbon: [], pos: [0, 40, 0] },
    ];
  }

  sampleGateSpline(gates, progress) {
    const n = gates.length;
    const pWrapped = ((progress % n) + n) % n;
    const i0 = Math.floor(pWrapped);
    const i1 = (i0 + 1) % n;
    const t = pWrapped - i0;
    const smoothT = t * t * (3 - 2 * t);
    const pos = v3Lerp(gates[i0].pos, gates[i1].pos, smoothT);
    const fwd = v3Norm(v3Sub(gates[i1].pos, gates[i0].pos));
    return { pos, fwd };
  }

  // Seed smooth cyan slipstream ribbons behind each ghost rival so frame 1 looks kinetic immediately!
  seed(gates, p0 = 1.72, p1 = 2.78) {
    if (!gates || gates.length < 3) return;
    this.rivals[0].progress = p0;
    this.rivals[1].progress = p1;
    for (const rv of this.rivals) {
      rv.leftRibbon = [];
      rv.rightRibbon = [];
      for (let k = 18; k >= 0; k--) {
        const s = this.sampleGateSpline(gates, rv.progress - k * 0.025);
        const flatR = v3Norm(v3Cross([0, 1, 0], s.fwd));
        const up = v3Cross(s.fwd, flatR);
        const bank = Math.sin((rv.progress - k * 0.025) * 2.2) * rv.rollWave;
        const right = v3Norm(v3Add(v3Scale(flatR, Math.cos(bank)), v3Scale(up, -Math.sin(bank))));
        rv.leftRibbon.push({ pos: v3Add(s.pos, v3Scale(right, -5.2)), side: up });
        rv.rightRibbon.push({ pos: v3Add(s.pos, v3Scale(right, 5.2)), side: up });
        if (k === 0) rv.pos = s.pos;
      }
    }
  }

  updateAndRender(renderer, gates, dt, time) {
    if (!gates || gates.length < 3) return;
    for (const rv of this.rivals) {
      rv.progress = (rv.progress + dt * rv.speed) % gates.length;
      const s = this.sampleGateSpline(gates, rv.progress);
      const flatR = v3Norm(v3Cross([0, 1, 0], s.fwd));
      const flatU = v3Cross(s.fwd, flatR);
      const bank = Math.sin(rv.progress * 2.2 + time * 0.6) * rv.rollWave;
      const right = v3Norm(v3Add(v3Scale(flatR, Math.cos(bank)), v3Scale(flatU, -Math.sin(bank))));
      const up = v3Norm(v3Cross(right, s.fwd));
      rv.pos = s.pos;

      rv.leftRibbon.push({ pos: v3Add(s.pos, v3Scale(right, -5.2)), side: up });
      rv.rightRibbon.push({ pos: v3Add(s.pos, v3Scale(right, 5.2)), side: up });
      if (rv.leftRibbon.length > 26) rv.leftRibbon.shift();
      if (rv.rightRibbon.length > 26) rv.rightRibbon.shift();

      const m = m4FromBasis(s.pos, right, up, s.fwd);
      renderer.drawMesh(this.mesh, m, {
        ghost: true,
        alpha: 0.48,
        emissive: [0.14, 0.56, 0.78],
      });

      emitRibbonTrail(renderer, rv.leftRibbon, [0.42, 0.90, 1.0], 0.52, 0.52);
      emitRibbonTrail(renderer, rv.rightRibbon, [0.42, 0.90, 1.0], 0.52, 0.52);
    }
  }
}

export class Aircraft {
  constructor(renderer) {
    this.airframeMesh = renderer.uploadMesh(buildAirframeMesh());
    this.canopyMesh = renderer.uploadMesh(buildCanopyGlassMesh());
    this.propMesh = renderer.uploadMesh(buildPropellerMesh());
    this.propDiscMesh = renderer.uploadMesh(buildPropDiscMesh());

    this.pos = [-74, 44, 108];
    this.vel = [0, 0, -56];
    this.yaw = 0.62;
    this.pitch = 0.0;
    this.roll = 0.0;

    this.speedMs = 60;
    this.throttle = 0.76;
    this.fuel = 0.94;
    this.flapsIndex = 0;
    this.propAngle = 0;

    this.pitchInput = 0;
    this.rollInput = 0;
    this.yawInput = 0;

    this.vsFpm = 0;
    this.thermalLiftFpm = 0;
    this.inThermal = false;
    this.onRunway = false;
    this.landed = false;
    this.stallWarning = false;
    this.gearWarning = false;
    this.touchdownFpm = 0;
    this.touchdownRollDeg = 0;
    this.touchdownCenterM = 0;
    this.touchdownAlongM = 42;
    this.touchdownSpeedKt = 68;
    this.touchdownFlapsIndex = 0;
    this.vibration = 0;
    this.instrumentBias = { asiBiasKt: 0, altBiasFt: 0, gyroDriftDeg: 0, aiRollOffset: 0, vsiScale: 1 };

    this.forward = [0, 0, -1];
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
    this.modelMatrix = new Float32Array(16);
    this.leftRibbon = [];
    this.rightRibbon = [];

    this.updateBasis();
  }

  reset(route) {
    this.pos = [...route.startPos];
    this.yaw = route.startYaw;
    this.pitch = route.startPitch;
    this.roll = route.startRoll;
    this.speedMs = 62;
    this.throttle = 0.76;
    this.fuel = 0.96;
    this.flapsIndex = 0;
    this.vsFpm = 0;
    this.thermalLiftFpm = 0;
    this.inThermal = false;
    this.onRunway = false;
    this.landed = false;
    this.stallWarning = false;
    this.gearWarning = false;
    this.touchdownFpm = 0;
    this.touchdownRollDeg = 0;
    this.touchdownCenterM = 0;
    this.touchdownAlongM = 42;
    this.touchdownSpeedKt = 68;
    this.touchdownFlapsIndex = 0;
    this.pitchInput = 0;
    this.rollInput = 0;
    this.yawInput = 0;
    this.vibration = 0;
    this.instrumentBias = { asiBiasKt: 0, altBiasFt: 0, gyroDriftDeg: 0, aiRollOffset: 0, vsiScale: 1 };
    this.leftRibbon = [];
    this.rightRibbon = [];
    this.updateBasis();
    this.vel = v3Scale(this.forward, this.speedMs);
  }

  // Generate a sweeping curved contrail ribbon arc trailing behind the current banked pose.
  seedBankingContrail() {
    this.leftRibbon = [];
    this.rightRibbon = [];
    const steps = 28;
    const bankSign = this.roll >= 0 ? 1 : -1;
    for (let i = steps; i >= 0; i--) {
      const s = i * 1.15;
      const curve = (i / steps) * (i / steps) * 14.0 * bankSign;
      const drop = (i / steps) * 3.8;
      const center = v3Add(
        v3Add(this.pos, v3Scale(this.forward, -s)),
        v3Add(v3Scale(this.right, -curve), [0, -drop, 0]),
      );
      this.leftRibbon.push({
        pos: v3Add(center, v3Scale(this.right, -5.75)),
        side: this.up,
      });
      this.rightRibbon.push({
        pos: v3Add(center, v3Scale(this.right, 5.75)),
        side: this.up,
      });
    }
  }

  cycleFlaps() {
    this.flapsIndex = (this.flapsIndex + 1) % 3;
    return this.flapsLabel();
  }

  flapsLabel() {
    return this.flapsIndex === 0 ? 'FLAPS UP' : this.flapsIndex === 1 ? 'FLAPS T/O' : 'FLAPS LDG';
  }

  getAirspeedKt() {
    return Math.max(0, this.speedMs * 1.94384 + (this.instrumentBias.asiBiasKt || 0));
  }

  getAltitudeFt() {
    return Math.max(0, this.pos[1] * 3.28084 + (this.instrumentBias.altBiasFt || 0));
  }

  getHeadingDeg() {
    let deg = Math.round((this.yaw * 180) / Math.PI + (this.instrumentBias.gyroDriftDeg || 0)) % 360;
    if (deg < 0) deg += 360;
    return deg;
  }

  getIndicatedVsFpm() {
    return this.vsFpm * (this.instrumentBias.vsiScale || 1);
  }

  updateBasis() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const fwd = [sy * cp, sp, -cy * cp];
    const flatRight = [cy, 0, sy];
    const flatUp = v3Norm(v3Cross(flatRight, fwd));
    const right = v3Norm(v3Add(v3Scale(flatRight, cr), v3Scale(flatUp, -sr)));
    const up = v3Norm(v3Cross(right, fwd));

    this.forward = fwd;
    this.right = right;
    this.up = up;
    this.modelMatrix = m4FromBasis(this.pos, right, up, fwd);
  }

  update(dt, controls, route, allowLanding, env = null) {
    const clampedDt = Math.min(dt, 0.05);
    const dmg = env && env.damageEffects ? env.damageEffects : null;
    const flt = env && env.faultMods ? env.faultMods : null;
    const af = env && env.airframe ? env.airframe : null;
    const cargo = env && env.cargoLoad ? env.cargoLoad : null;
    const gust = env && env.gustVec ? env.gustVec : [0, 0, 0];

    this.instrumentBias = flt
      ? {
          asiBiasKt: flt.asiBiasKt,
          altBiasFt: flt.altBiasFt,
          gyroDriftDeg: flt.gyroDriftDeg,
          aiRollOffset: flt.aiRollOffset,
          vsiScale: flt.vsiScale,
        }
      : { asiBiasKt: 0, altBiasFt: 0, gyroDriftDeg: 0, aiRollOffset: 0, vsiScale: 1 };

    this.vibration = (dmg ? dmg.vibration : 0) + (flt ? flt.vibration : 0);

    const lagFactor = flt ? 1 - flt.controlLag : 1;
    this.pitchInput = damp(this.pitchInput, controls.pitch, 9 * lagFactor, clampedDt);
    this.rollInput = damp(this.rollInput, controls.roll, 10 * lagFactor, clampedDt);
    this.yawInput = damp(this.yawInput, controls.yaw, 9 * lagFactor, clampedDt);

    if (controls.throttleDelta !== 0) {
      this.throttle = clamp(this.throttle + controls.throttleDelta * clampedDt * 0.58, 0, 1);
    } else if (flt && flt.throttleCreep) {
      this.throttle = clamp(this.throttle + flt.throttleCreep * clampedDt, 0.12, 1);
    }

    if (this.landed) {
      this.speedMs = Math.max(0, this.speedMs - clampedDt * 22);
      this.throttle = damp(this.throttle, 0.08, 4, clampedDt);
      this.pitch = damp(this.pitch, 0.03, 5, clampedDt);
      this.roll = damp(this.roll, 0, 7, clampedDt);
      if (dmg && dmg.gearPullYaw) {
        this.yaw = wrapAngle(this.yaw + dmg.gearPullYaw * (this.speedMs / 40) * clampedDt);
      }
      this.pos[0] += this.forward[0] * this.speedMs * clampedDt;
      this.pos[2] += this.forward[2] * this.speedMs * clampedDt;
      this.pos[1] = RUNWAY.start[1] + 1.55;
      this.vsFpm = damp(this.vsFpm, 0, 8, clampedDt);
      this.stallWarning = false;
      this.gearWarning = false;
      this.propAngle += clampedDt * (12 + this.throttle * 38);
      this.updateBasis();
      return { event: null };
    }

    // Thermal lift columns
    let thermalMs = 0;
    for (let i = 0; i < route.thermals.length; i++) {
      const th = route.thermals[i];
      const d = Math.hypot(this.pos[0] - th.pos[0], this.pos[2] - th.pos[2]);
      if (d < th.radius && this.pos[1] >= th.pos[1] && this.pos[1] <= th.pos[1] + th.height) {
        const strength = 1 - (d / th.radius) * 0.65;
        const fpm = th.liftFpm * strength;
        if (fpm > thermalMs * 196.85) thermalMs = fpm / 196.85;
      }
    }
    this.inThermal = thermalMs > 0.4;
    this.thermalLiftFpm = damp(this.thermalLiftFpm, thermalMs * 196.85, 5, clampedDt);

    const authority = clamp((this.speedMs - 20) / 36, 0.35, 1.15);
    const rollRate =
      2.05 * authority * (af ? af.rollMult : 1) * (cargo ? cargo.rollInertia : 1) *
      (flt ? flt.rollMult : 1) * (dmg ? dmg.rollAuthorityMult : 1);
    const pitchRate = 1.28 * authority * (flt ? flt.pitchMult : 1) * (dmg ? dmg.pitchAuthorityMult : 1);
    const yawRate = 0.72 * (flt ? flt.yawMult : 1) * (dmg ? dmg.yawAuthorityMult : 1);

    const rollBias = (flt ? flt.rollBias : 0) + (dmg ? dmg.rollTrimOffset : 0);
    const pitchBias = (flt ? flt.pitchBias : 0) + (dmg ? dmg.pitchTrimOffset : 0) + (cargo ? cargo.pitchBias : 0);
    const yawBias = flt ? flt.yawBias : 0;

    if (Math.abs(controls.roll) > 0.02) {
      this.roll = clamp(this.roll + (this.rollInput * rollRate + rollBias) * clampedDt, -1.25, 1.25);
    } else {
      this.roll = clamp(damp(this.roll, rollBias * 2.2, 0.55, clampedDt), -1.25, 1.25);
    }
    this.pitch = clamp(this.pitch + (this.pitchInput * pitchRate + pitchBias) * clampedDt, -0.78, 0.78);

    const bankTurnRate = Math.sin(this.roll) * 0.78 * clamp(56 / Math.max(this.speedMs, 34), 0.7, 1.35);
    this.yaw = wrapAngle(this.yaw + (bankTurnRate + this.yawInput * yawRate + yawBias) * clampedDt);

    const flapDrag = (this.flapsIndex === 0 ? 0 : this.flapsIndex === 1 ? 0.16 : 0.38) * (flt ? flt.flapDragMult : 1);
    const flapLift = (this.flapsIndex === 0 ? 0 : this.flapsIndex === 1 ? 1.8 : 3.4) * (flt ? flt.liftMult : 1);
    const hasFuel = this.fuel > 0.002;
    const thrustMult = (af ? af.thrustMult : 1) * (flt ? flt.thrustMult : 1) * (dmg ? dmg.thrustCapMult : 1);
    const thrust = (hasFuel ? this.throttle : 0) * 30.0 * thrustMult;
    const baseDrag = 0.0042 * (af ? af.dragMult : 1) + (flt ? flt.dragAdd : 0) + (dmg ? dmg.extraDrag : 0) + (cargo ? cargo.dragAdd : 0);
    const drag = (baseDrag + flapDrag * 0.0038) * this.speedMs * this.speedMs;
    const gravAccel = -Math.sin(this.pitch) * 14.5;

    this.speedMs = clamp(this.speedMs + (thrust - drag + gravAccel) * clampedDt, 24, 98);

    if (hasFuel) {
      const burnMult = (flt ? flt.fuelBurnMult : 1) / (af ? af.fuelMult : 1);
      const burn = (0.0012 + this.throttle * 0.0042) * burnMult * (this.inThermal ? 0.35 : 1.0);
      const leak = (flt ? flt.fuelLeakRate : 0) + (dmg ? dmg.fuelLeakPerSec : 0);
      this.fuel = Math.max(0, this.fuel - (burn + leak) * clampedDt);
    }

    // Live STALL and GEAR / LOW-APPROACH warning states for cockpit warning lamps!
    const minSpeed = this.flapsIndex === 2 ? 27 : 34;
    this.stallWarning = this.speedMs < minSpeed + 5.5 || (this.pitch > 0.42 && this.speedMs < 42);
    if (this.speedMs < minSpeed && this.pitch > -0.1) {
      this.pitch -= (minSpeed - this.speedMs) * 0.04 * clampedDt;
    }

    this.updateBasis();

    const prevY = this.pos[1];
    const bankSink = (1 - Math.cos(this.roll)) * 3.4;
    const liftPen = dmg ? dmg.liftPenalty : 0;
    const wind = (env && env.windVec) || route.windVec || [0, 0, 0];

    const vx = this.forward[0] * this.speedMs + wind[0] + gust[0];
    const vy = this.forward[1] * this.speedMs + thermalMs + flapLift * 0.45 - bankSink - liftPen + gust[1];
    const vz = this.forward[2] * this.speedMs + wind[2] + gust[2];

    this.vel = [vx, vy, vz];
    this.pos[0] += vx * clampedDt;
    this.pos[1] += vy * clampedDt;
    this.pos[2] += vz * clampedDt;

    const distFromCenter = Math.hypot(this.pos[0], this.pos[2] + 120);
    if (distFromCenter > 980) {
      const toCenter = Math.atan2(-this.pos[0], this.pos[2] + 120);
      this.yaw = wrapAngle(lerp(this.yaw, toCenter, clampedDt * 0.8));
    }

    const rawFpm = ((this.pos[1] - prevY) / clampedDt) * 196.85;
    this.vsFpm = damp(this.vsFpm, rawFpm, 7, clampedDt);
    this.propAngle += clampedDt * (18 + this.throttle * 48);

    // Continuous smooth sweeping white contrail spray behind wingtips
    const leftTip = v3Add(this.pos, v3Scale(this.right, -5.75));
    const rightTip = v3Add(this.pos, v3Scale(this.right, 5.75));
    this.leftRibbon.push({ pos: leftTip, side: this.up });
    this.rightRibbon.push({ pos: rightTip, side: this.up });
    if (this.leftRibbon.length > 34) this.leftRibbon.shift();
    if (this.rightRibbon.length > 34) this.rightRibbon.shift();

    // Check Runway 09 proximity for GEAR warning lamp & touchdown
    const rw = runwayLocalCoords(this.pos[0], this.pos[2]);
    const nearRunway = rw.along >= -140 && rw.along <= RUNWAY.length + 40 && Math.abs(rw.across) <= 55;
    this.gearWarning = (nearRunway && this.pos[1] < 48 && (this.flapsIndex === 0 || this.speedMs > 56))
      || (dmg && dmg.gearPullYaw > 0.02);

    const overRunway = rw.along >= -8 && rw.along <= RUNWAY.length + 8 && Math.abs(rw.across) <= 13.5;
    const deckY = RUNWAY.start[1] + 1.55;

    if (overRunway && this.pos[1] <= deckY + 0.6) {
      this.pos[1] = deckY;
      this.onRunway = true;
      const rollDeg = Math.abs(this.roll / DEG);
      const speedKt = this.speedMs * 1.94384;
      if (allowLanding && speedKt < 122 && rollDeg < 28 && this.vsFpm > -980) {
        this.landed = true;
        this.touchdownFpm = Math.round(this.vsFpm);
        this.touchdownRollDeg = Math.round(rollDeg);
        this.touchdownCenterM = Number(rw.across.toFixed(1));
        this.touchdownAlongM = Math.round(clamp(rw.along, 0, RUNWAY.length));
        this.touchdownSpeedKt = Math.round(speedKt);
        this.touchdownFlapsIndex = this.flapsIndex;
        return { event: 'landed', hardGear: this.vsFpm < -520 };
      }
      this.pitch = Math.max(this.pitch, 0.08);
      return { event: 'gear-bump' };
    }

    this.onRunway = false;
    const groundY = Math.max(0, getTerrainHeight(this.pos[0], this.pos[2]));
    if (this.pos[1] < groundY + 2.8) {
      this.pos[1] = groundY + 4.5;
      this.pitch = Math.max(this.pitch, 0.22);
      this.roll *= 0.4;
      this.speedMs = Math.max(this.speedMs, 46);
      return { event: 'skim', hitZone: groundY > 1 ? 'wing' : 'gear' };
    }

    return { event: null };
  }

  render(renderer) {
    renderer.drawMesh(this.airframeMesh, this.modelMatrix);
    const propM = m4Mul(this.modelMatrix, m4RotateZ(this.propAngle));
    renderer.drawMesh(this.propMesh, propM, { doubleSided: true });

    // Translucent tinted glass canopy showing the seated helmeted pilot inside!
    renderer.drawMesh(this.canopyMesh, this.modelMatrix, {
      alpha: 0.34,
      emissive: [0.08, 0.06, 0.04],
      noDepthWrite: true,
    });

    // Warm sunset-lit propeller motion-blur disc
    const discAlpha = clamp(0.20 + this.throttle * 0.28, 0.18, 0.46);
    renderer.drawMesh(this.propDiscMesh, propM, {
      alpha: discAlpha,
      doubleSided: true,
      noDepthWrite: true,
    });

    // Sweeping white aerodynamic contrail spray ribbons behind both wingtips
    const bankStrength = clamp(0.45 + Math.abs(this.roll) * 0.85, 0.34, 0.88);
    emitRibbonTrail(renderer, this.leftRibbon, [1.0, 0.96, 0.92], bankStrength * 0.72, 0.38);
    emitRibbonTrail(renderer, this.rightRibbon, [1.0, 0.96, 0.92], bankStrength * 0.72, 0.38);
  }
}
