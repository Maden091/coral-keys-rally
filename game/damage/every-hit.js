// Per-hit structural & mechanical damage model for Coral Keys Rally.
// Every physical hit (wing, tail, engine, gear, fuel) changes flight handling immediately
// and records a timestamped incident for HUD warnings and landing debrief.

import { clamp } from '../math.js';

export const DAMAGE_ZONES = ['wing', 'tail', 'engine', 'gear', 'fuel'];

export class DamageModel {
  constructor() {
    this.reset();
  }

  reset() {
    // Remaining structural integrity per zone (1.0 = pristine, 0.0 = heavily damaged)
    this.zones = {
      wing: 1.0,
      tail: 1.0,
      engine: 1.0,
      gear: 1.0,
      fuel: 1.0,
    };
    this.wingSideBias = 0; // -1 port wing hit pulls left, +1 starboard hit pulls right
    this.hits = [];
    this.lastHitTime = -10;
    this.lastHitLabel = '';
  }

  applyHit(zone, severity, cause, timeSec, side = 1) {
    if (!this.zones[zone]) return null;
    const dmg = clamp(severity, 0.06, 0.55);
    this.zones[zone] = clamp(this.zones[zone] - dmg, 0.25, 1.0);
    if (zone === 'wing') {
      this.wingSideBias = clamp(this.wingSideBias + Math.sign(side || 1) * dmg, -0.7, 0.7);
    }
    const record = {
      id: this.hits.length + 1,
      zone,
      severity: Number(dmg.toFixed(2)),
      cause,
      timeSec: Number(timeSec.toFixed(1)),
      remainingPct: Math.round(this.zones[zone] * 100),
    };
    this.hits.push(record);
    this.lastHitTime = timeSec;
    this.lastHitLabel = `${zone.toUpperCase()} HIT (${record.remainingPct}%)`;
    return record;
  }

  getOverallIntegrityPct() {
    const sum = this.zones.wing + this.zones.tail + this.zones.engine + this.zones.gear + this.zones.fuel;
    return Math.round((sum / 5) * 100);
  }

  // Computes live aerodynamic & propulsion deltas consumed by aircraft.js each tick.
  getHandlingEffects(timeSec) {
    const wingLoss = 1 - this.zones.wing;
    const tailLoss = 1 - this.zones.tail;
    const engLoss = 1 - this.zones.engine;
    const gearLoss = 1 - this.zones.gear;
    const fuelLoss = 1 - this.zones.fuel;

    // Damaged engine introduces periodic thrust sputter
    const sputter = engLoss > 0.12
      ? Math.max(0, Math.sin(timeSec * 19) * Math.sin(timeSec * 4.3)) * engLoss * 0.26
      : 0;

    return {
      rollAuthorityMult: 1 - wingLoss * 0.42,
      pitchAuthorityMult: 1 - tailLoss * 0.44,
      yawAuthorityMult: 1 - tailLoss * 0.5,
      rollTrimOffset: this.wingSideBias * 0.24,
      pitchTrimOffset: -tailLoss * 0.08,
      thrustCapMult: clamp(1 - engLoss * 0.45 - sputter, 0.42, 1.0),
      extraDrag: wingLoss * 0.0014 + gearLoss * 0.0011 + tailLoss * 0.0006,
      liftPenalty: wingLoss * 1.9,
      fuelLeakPerSec: fuelLoss > 0.05 ? fuelLoss * 0.0068 : 0,
      gearPullYaw: gearLoss * 0.18,
      vibration: engLoss * 1.6 + wingLoss * 0.6,
    };
  }

  summaryText() {
    if (this.hits.length === 0) return 'PRISTINE 100%';
    const worst = DAMAGE_ZONES.reduce((a, b) => (this.zones[a] <= this.zones[b] ? a : b));
    return `${this.getOverallIntegrityPct()}% (${worst.toUpperCase()} ${Math.round(this.zones[worst] * 100)}%)`;
  }
}
