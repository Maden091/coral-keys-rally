// Glossy red-orange aerobatic aircraft 3D geometry and flight dynamics.

import {
  DEG,
  MeshBuilder,
  clamp,
  damp,
  lerp,
  m4FromBasis,
  m4Mul,
  m4RotateZ,
  m4Translate,
  v3Add,
  v3Cross,
  v3Norm,
  v3Scale,
  wrapAngle,
} from './math.js';
import { RUNWAY, getTerrainHeight, runwayLocalCoords } from './world.js';

const RED_ORANGE = [0.98, 0.18, 0.03];
const RED_DARK = [0.74, 0.10, 0.02];
const WHITE = [0.97, 0.97, 0.98];
const CANOPY_GLASS = [0.10, 0.24, 0.36];
const DARK_METAL = [0.16, 0.19, 0.23];
const CHROME = [0.85, 0.89, 0.93];
const YELLOW_TIP = [1.0, 0.84, 0.16];

// Build sculpted multi-station fuselage with racing stripes, wings, tail, gear & canopy.
function buildAirframeMesh() {
  const mb = new MeshBuilder();

  // 1. Lofted tapered fuselage along local -Z (nose = -4.2) to +Z (tail = +4.2)
  const stations = [
    { z: -4.20, rx: 0.34, ry: 0.34, yOff: 0.00 },
    { z: -3.65, rx: 0.66, ry: 0.62, yOff: 0.02 },
    { z: -2.60, rx: 0.78, ry: 0.76, yOff: 0.06 },
    { z: -1.10, rx: 0.82, ry: 0.82, yOff: 0.08 },
    { z:  0.40, rx: 0.76, ry: 0.74, yOff: 0.06 },
    { z:  1.90, rx: 0.54, ry: 0.56, yOff: 0.06 },
    { z:  3.35, rx: 0.32, ry: 0.36, yOff: 0.08 },
    { z:  4.25, rx: 0.14, ry: 0.20, yOff: 0.10 },
  ];
  const radialSegs = 20;

  const ringPoints = (st) => {
    const pts = [];
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Slight flattened belly and sleek sculpted crown
      const ry = sa < 0 ? st.ry * 0.86 : st.ry;
      const p = [ca * st.rx, st.yOff + sa * ry, st.z];
      const n = v3Norm([ca / st.rx, sa / ry, 0.04]);
      pts.push({ p, n, a });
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
      // Swept crisp white side racing stripe along flanks
      const stripeCenter = -0.10 + (zMid + 3.0) * 0.075;
      const isSideStripe = Math.abs(Math.cos(ang)) > 0.65 && Math.abs(sideSin - stripeCenter) < 0.20 && zMid > -3.7 && zMid < 3.5;
      const isBelly = sideSin < -0.55;
      const col = isSideStripe ? WHITE : isBelly ? RED_DARK : RED_ORANGE;
      const rough = isSideStripe ? 0.18 : 0.16;
      const base = mb.verts.length / 11;
      mb.addVertex(a.p, a.n, col, rough, 0.12);
      mb.addVertex(b.p, b.n, col, rough, 0.12);
      mb.addVertex(c.p, c.n, col, rough, 0.12);
      mb.addVertex(d.p, d.n, col, rough, 0.12);
      mb.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  // Cowling front face & intake scoop
  mb.addCylinder(0, 0, -4.18, 0, 0, -4.35, 0.34, 0.28, 16, DARK_METAL, 0.3, 0.5);
  mb.addBox(0, -0.44, -3.55, 0.48, 0.24, 0.65, DARK_METAL, 0.35, 0.4);

  // 2. Sculpted Bubble Cockpit Canopy + Interior Headrest
  mb.addSphere(0, 0.80, -0.55, 0.60, 0.54, 1.75, 12, 18, CANOPY_GLASS, 0.08, 0.35);
  // Canopy frame bow & windscreen arch
  mb.addBox(0, 0.84, -1.62, 1.02, 0.08, 0.08, DARK_METAL, 0.3, 0.4);
  mb.addBox(0, 0.58, 0.28, 0.44, 0.56, 0.28, DARK_METAL, 0.7, 0.0);

  // 3. Tapered Low Aerobatic Wings with Double White Racing Stripes
  const addWingHalf = (side) => {
    // 4 spanwise airfoil panels for rich racing stripe bands
    const spans = [
      { x: 0.62, zLead: -1.68, zTrail: 0.42, thick: 0.24, y: -0.14 },
      { x: 2.15, zLead: -1.45, zTrail: 0.30, thick: 0.20, y: -0.06 },
      { x: 3.45, zLead: -1.24, zTrail: 0.20, thick: 0.16, y: 0.01 },
      { x: 4.55, zLead: -1.04, zTrail: 0.12, thick: 0.12, y: 0.08 },
      { x: 5.35, zLead: -0.84, zTrail: 0.04, thick: 0.08, y: 0.13 },
    ];
    for (let i = 0; i < spans.length - 1; i++) {
      const s0 = spans[i], s1 = spans[i + 1];
      const x0 = s0.x * side, x1 = s1.x * side;
      // Split chord into 3 strips: leading orange, crisp white chevron stripe, trailing orange
      const strips = [
        { t0: 0.0, t1: 0.34, col: RED_ORANGE },
        { t0: 0.34, t1: 0.56, col: WHITE },
        { t0: 0.56, t1: 1.0, col: i === 2 ? WHITE : RED_ORANGE },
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

        const top0a = [x0, s0.y + h0a, z0a];
        const top0b = [x0, s0.y + h0b, z0b];
        const top1a = [x1, s1.y + h1a, z1a];
        const top1b = [x1, s1.y + h1b, z1b];

        const bot0a = [x0, s0.y - h0a * 0.45, z0a];
        const bot0b = [x0, s0.y - h0b * 0.45, z0b];
        const bot1a = [x1, s1.y - h1a * 0.45, z1a];
        const bot1b = [x1, s1.y - h1b * 0.45, z1b];

        if (side > 0) {
          mb.addQuad(top0a, top0b, top1b, top1a, st.col, 0.16, 0.12);
          mb.addQuad(bot0a, bot1a, bot1b, bot0b, RED_DARK, 0.22, 0.08);
        } else {
          mb.addQuad(top0a, top1a, top1b, top0b, st.col, 0.16, 0.12);
          mb.addQuad(bot0a, bot0b, bot1b, bot1a, RED_DARK, 0.22, 0.08);
        }
      }
      // Leading edge bevel
      const le0 = [x0, s0.y, s0.zLead], le1 = [x1, s1.y, s1.zLead];
      const top0 = [x0, s0.y + s0.thick * 0.35, lerp(s0.zLead, s0.zTrail, 0.08)];
      const top1 = [x1, s1.y + s1.thick * 0.35, lerp(s1.zLead, s1.zTrail, 0.08)];
      if (side > 0) mb.addQuad(le0, top0, top1, le1, RED_ORANGE, 0.16, 0.12);
      else mb.addQuad(le0, le1, top1, top0, RED_ORANGE, 0.16, 0.12);
    }
    // Wingtip fairing & red/green navigation strobe pod
    const tipCol = side < 0 ? [1.0, 0.18, 0.15] : [0.16, 0.96, 0.45];
    mb.addSphere(5.38 * side, 0.14, -0.45, 0.16, 0.10, 0.44, 6, 8, WHITE, 0.18, 0.15);
    mb.addSphere(5.46 * side, 0.15, -0.68, 0.09, 0.09, 0.12, 6, 8, tipCol, 0.15, 0.2);
  };
  addWingHalf(1);
  addWingHalf(-1);

  // 4. Horizontal Stabilizers + Elevators
  for (const side of [-1, 1]) {
    const x0 = 0.22 * side, x1 = 1.92 * side;
    const t0 = [x0, 0.18, 2.75], t1 = [x0, 0.16, 3.88], t2 = [x1, 0.16, 3.72], t3 = [x1, 0.18, 3.05];
    const b0 = [x0, 0.06, 2.75], b1 = [x0, 0.08, 3.88], b2 = [x1, 0.08, 3.72], b3 = [x1, 0.06, 3.05];
    if (side > 0) {
      mb.addQuad(t0, t1, t2, t3, RED_ORANGE, 0.18, 0.1);
      mb.addQuad(b0, b3, b2, b1, RED_DARK, 0.24, 0.08);
    } else {
      mb.addQuad(t0, t3, t2, t1, RED_ORANGE, 0.18, 0.1);
      mb.addQuad(b0, b1, b2, b3, RED_DARK, 0.24, 0.08);
    }
    mb.addQuad(t0, t3, b3, b0, RED_ORANGE, 0.18, 0.1);
    mb.addQuad(t1, b1, b2, t2, WHITE, 0.2, 0.1);
  }

  // 5. Swept Vertical Tail Fin + Rudder with White Racing Stripe
  {
    const w = 0.09;
    const p0 = [0, 0.22, 2.40];
    const p1 = [0, 0.20, 4.10];
    const p2 = [0, 1.88, 3.96];
    const p3 = [0, 1.72, 3.30];
    for (const s of [-1, 1]) {
      const a = [s * w, p0[1], p0[2]];
      const b = [s * w * 0.7, p1[1], p1[2]];
      const c = [s * w * 0.5, p2[1], p2[2]];
      const d = [s * w * 0.6, p3[1], p3[2]];
      if (s > 0) mb.addQuad(a, b, c, d, RED_ORANGE, 0.16, 0.12);
      else mb.addQuad(a, d, c, b, RED_ORANGE, 0.16, 0.12);
    }
    // White rudder accent band
    mb.addBox(0, 1.15, 3.82, 0.18, 0.92, 0.34, WHITE, 0.18, 0.1);
    // Tail cap
    mb.addSphere(0, 1.80, 3.65, 0.08, 0.12, 0.38, 6, 8, RED_ORANGE, 0.16, 0.1);
  }

  // 6. Aerodynamic Fixed Landing Gear Struts & Wheel Spats (Wheel Pants)
  for (const side of [-1, 1]) {
    mb.addCylinder(side * 0.55, -0.35, -1.25, side * 1.38, -1.25, -1.32, 0.09, 0.06, 8, WHITE, 0.22, 0.2);
    mb.addSphere(side * 1.42, -1.34, -1.32, 0.19, 0.24, 0.64, 8, 12, RED_ORANGE, 0.16, 0.12);
    mb.addSphere(side * 1.42, -1.34, -1.52, 0.20, 0.16, 0.22, 6, 8, WHITE, 0.18, 0.1);
    mb.addCylinder(side * 1.42, -1.54, -1.32, side * 1.42, -1.46, -1.32, 0.20, 0.20, 10, DARK_METAL, 0.8, 0.0);
  }
  // Tailwheel
  mb.addCylinder(0, -0.04, 3.85, 0, -0.38, 4.02, 0.04, 0.03, 6, DARK_METAL, 0.5, 0.4);
  mb.addSphere(0, -0.44, 4.04, 0.08, 0.12, 0.12, 6, 8, DARK_METAL, 0.85, 0);

  return mb.build();
}

function buildPropellerMesh() {
  const mb = new MeshBuilder();
  // Polished chrome spinner cone
  mb.addCylinder(0, 0, -4.22, 0, 0, -4.92, 0.35, 0.03, 14, CHROME, 0.12, 0.88);
  // 3 sleek black aerobatic blades with yellow tips
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const px = -sa, py = ca;
    const z = -4.42;
    const rIn = 0.28, rMid = 1.28, rTip = 1.54;
    const w = 0.13;
    const p0 = [ca * rIn - px * w * 0.6, sa * rIn - py * w * 0.6, z];
    const p1 = [ca * rIn + px * w * 0.6, sa * rIn + py * w * 0.6, z + 0.05];
    const p2 = [ca * rMid + px * w, sa * rMid + py * w, z + 0.04];
    const p3 = [ca * rMid - px * w, sa * rMid - py * w, z - 0.03];
    const t2 = [ca * rTip + px * w * 0.6, sa * rTip + py * w * 0.6, z + 0.02];
    const t3 = [ca * rTip - px * w * 0.6, sa * rTip - py * w * 0.6, z - 0.02];
    mb.addQuad(p0, p1, p2, p3, DARK_METAL, 0.25, 0.35);
    mb.addQuad(p3, p2, t2, t3, YELLOW_TIP, 0.25, 0.1);
  }
  return mb.build();
}

function buildPropDiscMesh() {
  const mb = new MeshBuilder();
  const segs = 28;
  const r = 1.55;
  const z = -4.45;
  const center = mb.addVertex([0, 0, z], [0, 0, -1], [0.85, 0.90, 0.96], 0.2, 0.2);
  const ring = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring.push(mb.addVertex([Math.cos(a) * r, Math.sin(a) * r, z], [0, 0, -1], [0.95, 0.96, 0.98], 0.2, 0.1));
  }
  for (let i = 0; i < segs; i++) {
    mb.indices.push(center, ring[i], ring[i + 1]);
  }
  return mb.build();
}

export class Aircraft {
  constructor(renderer) {
    this.airframeMesh = renderer.uploadMesh(buildAirframeMesh());
    this.propMesh = renderer.uploadMesh(buildPropellerMesh());
    this.propDiscMesh = renderer.uploadMesh(buildPropDiscMesh());

    this.pos = [-74, 44, 110];
    this.vel = [0, 0, -52];
    this.yaw = 0.42;    // Radians, 0 = North (-Z), +PI/2 = East (+X)
    this.pitch = 0.0;   // Radians, +up, -down
    this.roll = 0.0;    // Radians, +right wing down

    this.speedMs = 56;  // ~109 kt
    this.throttle = 0.74;
    this.fuel = 0.94;   // 0..1
    this.flapsIndex = 0; // 0 = UP, 1 = T/O, 2 = LDG
    this.propAngle = 0;

    this.pitchInput = 0;
    this.rollInput = 0;
    this.yawInput = 0;

    this.vsFpm = 0;
    this.thermalLiftFpm = 0;
    this.inThermal = false;
    this.onRunway = false;
    this.landed = false;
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
    this.trails = [];

    this.updateBasis();
  }

  reset(route) {
    this.pos = [...route.startPos];
    this.yaw = route.startYaw;
    this.pitch = route.startPitch;
    this.roll = route.startRoll;
    this.speedMs = 58;
    this.throttle = 0.74;
    this.fuel = 0.96;
    this.flapsIndex = 0;
    this.vsFpm = 0;
    this.thermalLiftFpm = 0;
    this.inThermal = false;
    this.onRunway = false;
    this.landed = false;
    this.touchdownFpm = 0;
    this.touchdownRollDeg = 0;
    this.touchdownCenterM = 0;
    this.touchdownAlongM = 42;
    this.touchdownSpeedKt = 68;
    this.touchdownFlapsIndex = 0;
    this.vibration = 0;
    this.instrumentBias = { asiBiasKt: 0, altBiasFt: 0, gyroDriftDeg: 0, aiRollOffset: 0, vsiScale: 1 };
    this.pitchInput = 0;
    this.rollInput = 0;
    this.yawInput = 0;
    this.trails = [];
    this.updateBasis();
    this.vel = v3Scale(this.forward, this.speedMs);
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

    // Forward vector from yaw (0 = -Z, +90deg = +X) and pitch
    const fwd = [sy * cp, sp, -cy * cp];
    // Horizontal right before roll
    const flatRight = [cy, 0, sy];
    const flatUp = v3Norm(v3Cross(flatRight, fwd));

    // Apply roll around forward axis (+roll banks right wing down)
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

    // Control lag from worn cables/faults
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
      // Smooth runway roll-out deceleration (damaged gear pulls slightly off centerline)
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
      this.propAngle += clampedDt * (12 + this.throttle * 38);
      this.updateBasis();
      return { event: null };
    }

    // Check thermal lift columns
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

    // Control authority modulated by airspeed, airframe config, active faults, and per-hit damage
    const authority = clamp((this.speedMs - 20) / 36, 0.35, 1.15);
    const rollRate =
      2.05 *
      authority *
      (af ? af.rollMult : 1) *
      (cargo ? cargo.rollInertia : 1) *
      (flt ? flt.rollMult : 1) *
      (dmg ? dmg.rollAuthorityMult : 1);
    const pitchRate =
      1.28 *
      authority *
      (flt ? flt.pitchMult : 1) *
      (dmg ? dmg.pitchAuthorityMult : 1);
    const yawRate =
      0.72 *
      (flt ? flt.yawMult : 1) *
      (dmg ? dmg.yawAuthorityMult : 1);

    const rollBias = (flt ? flt.rollBias : 0) + (dmg ? dmg.rollTrimOffset : 0);
    const pitchBias = (flt ? flt.pitchBias : 0) + (dmg ? dmg.pitchTrimOffset : 0) + (cargo ? cargo.pitchBias : 0);
    const yawBias = flt ? flt.yawBias : 0;

    if (Math.abs(controls.roll) > 0.02) {
      this.roll = clamp(this.roll + (this.rollInput * rollRate + rollBias) * clampedDt, -1.25, 1.25);
    } else {
      this.roll = clamp(damp(this.roll, rollBias * 2.2, 0.55, clampedDt), -1.25, 1.25);
    }

    this.pitch = clamp(this.pitch + (this.pitchInput * pitchRate + pitchBias) * clampedDt, -0.78, 0.78);

    // Coordinated banking turn
    const bankTurnRate = Math.sin(this.roll) * 0.78 * clamp(56 / Math.max(this.speedMs, 34), 0.7, 1.35);
    this.yaw = wrapAngle(this.yaw + (bankTurnRate + this.yawInput * yawRate + yawBias) * clampedDt);

    // Airspeed physics: thrust vs drag, airframe & damage & fault modifiers
    const flapDrag = (this.flapsIndex === 0 ? 0 : this.flapsIndex === 1 ? 0.16 : 0.38) * (flt ? flt.flapDragMult : 1);
    const flapLift = (this.flapsIndex === 0 ? 0 : this.flapsIndex === 1 ? 1.8 : 3.4) * (flt ? flt.liftMult : 1);
    const hasFuel = this.fuel > 0.002;
    const thrustMult = (af ? af.thrustMult : 1) * (flt ? flt.thrustMult : 1) * (dmg ? dmg.thrustCapMult : 1);
    const thrust = (hasFuel ? this.throttle : 0) * 28.5 * thrustMult;
    const baseDrag = 0.0044 * (af ? af.dragMult : 1) + (flt ? flt.dragAdd : 0) + (dmg ? dmg.extraDrag : 0) + (cargo ? cargo.dragAdd : 0);
    const drag = (baseDrag + flapDrag * 0.0038) * this.speedMs * this.speedMs;
    const gravAccel = -Math.sin(this.pitch) * 14.2;

    this.speedMs = clamp(this.speedMs + (thrust - drag + gravAccel) * clampedDt, 24, 88);

    // Fuel consumption + punctured fuel tank / gasket leaks
    if (hasFuel) {
      const burnMult = (flt ? flt.fuelBurnMult : 1) / (af ? af.fuelMult : 1);
      const burn = (0.0012 + this.throttle * 0.0042) * burnMult * (this.inThermal ? 0.35 : 1.0);
      const leak = (flt ? flt.fuelLeakRate : 0) + (dmg ? dmg.fuelLeakPerSec : 0);
      this.fuel = Math.max(0, this.fuel - (burn + leak) * clampedDt);
    }

    // Gentle stall safeguard
    const minSpeed = this.flapsIndex === 2 ? 27 : 33;
    if (this.speedMs < minSpeed && this.pitch > -0.1) {
      this.pitch -= (minSpeed - this.speedMs) * 0.04 * clampedDt;
    }

    this.updateBasis();

    // Integrate 3D velocity with thermal lift, flaps lift, damage lift penalty, wind + gusts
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

    // Soft world boundary keeps flights around the Coral Keys archipelago
    const distFromCenter = Math.hypot(this.pos[0], this.pos[2] + 120);
    if (distFromCenter > 980) {
      const toCenter = Math.atan2(-this.pos[0], this.pos[2] + 120);
      this.yaw = wrapAngle(lerp(this.yaw, toCenter, clampedDt * 0.8));
    }

    const rawFpm = ((this.pos[1] - prevY) / clampedDt) * 196.85;
    this.vsFpm = damp(this.vsFpm, rawFpm, 7, clampedDt);
    this.propAngle += clampedDt * (16 + this.throttle * 46);

    const gLoad = Math.abs(this.roll) + Math.abs(this.pitchInput) * 0.7;
    if (gLoad > 0.36) {
      const leftTip = v3Add(this.pos, v3Scale(this.right, -5.35));
      const rightTip = v3Add(this.pos, v3Scale(this.right, 5.35));
      this.trails.push({ pos: leftTip, life: 1.0 }, { pos: rightTip, life: 1.0 });
      if (this.trails.length > 96) this.trails.splice(0, this.trails.length - 96);
    }
    for (let i = this.trails.length - 1; i >= 0; i--) {
      this.trails[i].life -= clampedDt * 1.4;
      if (this.trails[i].life <= 0) this.trails.splice(i, 1);
    }

    // Check Runway 09 Touchdown & Detailed Metrics
    const rw = runwayLocalCoords(this.pos[0], this.pos[2]);
    const overRunway = rw.along >= -8 && rw.along <= RUNWAY.length + 8 && Math.abs(rw.across) <= 13.5;
    const deckY = RUNWAY.start[1] + 1.55;

    if (overRunway && this.pos[1] <= deckY + 0.6) {
      this.pos[1] = deckY;
      this.onRunway = true;
      const rollDeg = Math.abs(this.roll / DEG);
      const speedKt = this.speedMs * 1.94384;
      if (allowLanding && speedKt < 118 && rollDeg < 28 && this.vsFpm > -980) {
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
    // Translucent spinning propeller blur disc
    const discAlpha = clamp(0.18 + this.throttle * 0.28, 0.16, 0.44);
    renderer.drawMesh(this.propDiscMesh, propM, {
      alpha: discAlpha,
      doubleSided: true,
      noDepthWrite: true,
    });

    // Sleek wingtip aerodynamic condensation wisps
    for (let i = 0; i < this.trails.length; i++) {
      const tr = this.trails[i];
      renderer.pushParticle(tr.pos, 0.96, 0.99, 1.0, tr.life * 0.28, 0.68);
    }
  }
}
