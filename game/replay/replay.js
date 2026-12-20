// Flight input recorder and smooth deterministic replay playback module.
// Captures timestamped pilot inputs and aircraft attitude/position keyframes each sortie.

import { lerp, v3Lerp, wrapAngle } from '../math.js';

export class FlightReplay {
  constructor() {
    this.frames = [];
    this.meta = null;
    this.recording = false;
    this.playing = false;
    this.playTime = 0;
    this.duration = 0;
    this.sampleAccum = 0;
    this.sampleInterval = 0.05; // 20 Hz input + pose log
  }

  startRecording(sortieMeta) {
    this.frames = [];
    this.meta = sortieMeta;
    this.recording = true;
    this.playing = false;
    this.playTime = 0;
    this.duration = 0;
    this.sampleAccum = this.sampleInterval;
  }

  stopRecording() {
    this.recording = false;
    this.duration = this.frames.length > 0 ? this.frames[this.frames.length - 1].t : 0;
  }

  recordTick(dt, elapsedSec, controls, aircraft, state) {
    if (!this.recording) return;
    this.sampleAccum += dt;
    if (this.sampleAccum < this.sampleInterval && this.frames.length > 0) return;
    this.sampleAccum = 0;

    // Cap at 6,000 samples (5 minutes at 20 Hz)
    if (this.frames.length >= 6000) return;

    this.frames.push({
      t: Number(elapsedSec.toFixed(3)),
      inP: Number(controls.pitch.toFixed(2)),
      inR: Number(controls.roll.toFixed(2)),
      inY: Number(controls.yaw.toFixed(2)),
      thr: Number(aircraft.throttle.toFixed(2)),
      flp: aircraft.flapsIndex,
      pos: [
        Number(aircraft.pos[0].toFixed(2)),
        Number(aircraft.pos[1].toFixed(2)),
        Number(aircraft.pos[2].toFixed(2)),
      ],
      yaw: Number(aircraft.yaw.toFixed(4)),
      pitch: Number(aircraft.pitch.toFixed(4)),
      roll: Number(aircraft.roll.toFixed(4)),
      spd: Number(aircraft.speedMs.toFixed(2)),
      vs: Math.round(aircraft.vsFpm),
      fuel: Number(aircraft.fuel.toFixed(3)),
      score: Math.round(state.score),
      cleared: state.clearedCount,
      chain: state.chain,
    });
    this.duration = elapsedSec;
  }

  canPlay() {
    return this.frames.length >= 4;
  }

  startPlayback() {
    if (!this.canPlay()) return false;
    this.recording = false;
    this.playing = true;
    this.playTime = 0;
    return true;
  }

  stopPlayback() {
    this.playing = false;
  }

  // Advances replay clock and applies interpolated recorded inputs + pose to aircraft & state.
  stepPlayback(dt, aircraft, state) {
    if (!this.playing || this.frames.length < 2) return false;
    this.playTime += dt;
    if (this.playTime >= this.duration) {
      this.playTime = 0; // Loop cleanly until pilot exits replay
    }

    // Binary search surrounding samples
    let lo = 0;
    let hi = this.frames.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.frames[mid].t <= this.playTime) lo = mid;
      else hi = mid;
    }
    const a = this.frames[lo];
    const b = this.frames[hi];
    const span = Math.max(0.0001, b.t - a.t);
    const u = Math.max(0, Math.min(1, (this.playTime - a.t) / span));

    aircraft.pos = v3Lerp(a.pos, b.pos, u);
    aircraft.yaw = wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * u);
    aircraft.pitch = lerp(a.pitch, b.pitch, u);
    aircraft.roll = lerp(a.roll, b.roll, u);
    aircraft.pitchInput = lerp(a.inP, b.inP, u);
    aircraft.rollInput = lerp(a.inR, b.inR, u);
    aircraft.yawInput = lerp(a.inY, b.inY, u);
    aircraft.throttle = lerp(a.thr, b.thr, u);
    aircraft.flapsIndex = a.flp;
    aircraft.speedMs = lerp(a.spd, b.spd, u);
    aircraft.vsFpm = lerp(a.vs, b.vs, u);
    aircraft.fuel = lerp(a.fuel, b.fuel, u);
    aircraft.propAngle += dt * (16 + aircraft.throttle * 46);
    aircraft.updateBasis();

    state.elapsed = this.playTime;
    state.score = a.score;
    state.clearedCount = a.cleared;
    state.activeGateIdx = a.cleared;
    state.chain = a.chain;
    state.gates.forEach((g, idx) => { g.cleared = idx < a.cleared; });
    return true;
  }

  getStatusLabel() {
    if (this.playing) {
      return `REPLAY ${this.playTime.toFixed(1)}s / ${this.duration.toFixed(1)}s`;
    }
    return this.frames.length > 0 ? `REC ${this.frames.length} FRAMES` : 'NO REPLAY';
  }
}
