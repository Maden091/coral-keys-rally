// Procedural WebAudio flight soundscape (prop engine, wind rush, gate chimes, thermal swell).

import { clamp } from './math.js';

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  unlock() {
    if (this.ready || this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      // Warm twin-oscillator propeller drone
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';
      osc.frequency.value = 82;
      sub.frequency.value = 41;
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      gain.gain.value = 0.0001;

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      sub.start();

      // Filtered noise airflow rush
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 460;
      wFilter.Q.value = 0.8;

      const wGain = ctx.createGain();
      wGain.gain.value = 0.0001;

      noise.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(ctx.destination);
      noise.start();

      this.engineOsc = osc;
      this.engineSub = sub;
      this.engineFilter = filter;
      this.engineGain = gain;
      this.windFilter = wFilter;
      this.windGain = wGain;
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ready && this.engineGain && this.windGain) {
      const now = this.ctx.currentTime;
      if (this.muted) {
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
        this.windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    }
    return this.muted;
  }

  update(aircraft, active) {
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.12);
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.12);
      return;
    }
    const rpmFreq = 58 + aircraft.throttle * 76 + aircraft.speedMs * 0.35;
    this.engineOsc.frequency.setTargetAtTime(rpmFreq, now, 0.06);
    this.engineSub.frequency.setTargetAtTime(rpmFreq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(190 + aircraft.throttle * 260, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.032 + aircraft.throttle * 0.035, now, 0.08);

    const speedNorm = clamp((aircraft.speedMs - 25) / 60, 0, 1);
    const thermalBoost = aircraft.inThermal ? 0.018 : 0;
    this.windFilter.frequency.setTargetAtTime(340 + speedNorm * 680 + (aircraft.inThermal ? 320 : 0), now, 0.08);
    this.windGain.gain.setTargetAtTime(0.01 + speedNorm * 0.025 + thermalBoost, now, 0.08);
  }

  playGateChime(chain) {
    if (!this.ready || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 523.25 * Math.pow(1.12246, Math.min(chain - 1, 5));
    [base, base * 1.25, base * 1.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.36);
    });
  }

  playTouchdown() {
    if (!this.ready || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.18);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}
