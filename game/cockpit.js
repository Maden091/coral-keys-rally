// Golden-Hour v2 First-Person Cockpit Interior Renderer.
// Renders sunset-lit red-orange cowling nose & blurred prop ahead, curved canopy struts,
// brushed charcoal instrument panel, 6 backlit analog gauges, dedicated STALL & GEAR
// warning lamps, a live VHF 122.8 MHz radio chatter mission strip, and a moving control yoke.

import { DEG, clamp, lerp } from './math.js';

export class CockpitView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.width = w;
    this.height = h;
    this.dpr = dpr;
  }

  clear() {
    this.canvas.style.display = 'none';
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  render(aircraft, time, state) {
    this.canvas.style.display = 'block';
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Tactile G-shift + prop/fault vibration
    const vib = (aircraft.vibration || 0) * 1.1;
    const shiftX = -aircraft.rollInput * 10 + Math.sin(time * 37) * vib;
    const shiftY = aircraft.pitchInput * 8 + Math.sin(time * 9) * (0.4 + aircraft.throttle * 0.65) + Math.cos(time * 43) * vib;

    ctx.save();
    ctx.translate(shiftX, shiftY);

    // 1. Sunset-lit Glossy Red-Orange Cowling Nose & Spinning Propeller ahead
    this.drawNoseAndProp(ctx, w, h, aircraft, time);

    // 2. Curved Canopy Bow & Warm Rim-Lit Side Struts
    this.drawCanopyFrame(ctx, w, h);

    // 3. Sculpted Glareshield & Brushed Gunmetal Instrument Panel
    const panelTop = h * 0.605;
    this.drawPanelBody(ctx, w, h, panelTop);

    // 4. Six Backlit Analog Gauges + STALL / GEAR Warning Lamps + VHF Radio Chatter Box
    this.drawInstruments(ctx, w, h, panelTop, aircraft, state, time);

    // 5. Articulated Control Yoke moving live with bank & pitch
    this.drawControlYoke(ctx, w, h, panelTop, aircraft);

    ctx.restore();
  }

  drawNoseAndProp(ctx, w, h, aircraft, time) {
    const cx = w * 0.5;
    const cowlingTop = h * 0.520;
    const cowlingBottom = h * 0.64;

    // Warm golden-hour spinning propeller blur disc
    const propY = cowlingTop - h * 0.012;
    const propR = Math.min(w, h) * 0.215;
    ctx.save();
    const discGrad = ctx.createRadialGradient(cx, propY, propR * 0.08, cx, propY, propR);
    discGrad.addColorStop(0, 'rgba(34, 24, 22, 0.26)');
    discGrad.addColorStop(0.55, 'rgba(255, 212, 168, 0.16)');
    discGrad.addColorStop(0.88, 'rgba(255, 198, 92, 0.24)');
    discGrad.addColorStop(1, 'rgba(255, 198, 92, 0.0)');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(cx, propY, propR, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, propY);
    for (let i = 0; i < 3; i++) {
      const a = aircraft.propAngle * 0.45 + (i * Math.PI * 2) / 3 + time * 18;
      ctx.save();
      ctx.rotate(a);
      const bGrad = ctx.createLinearGradient(0, 0, 0, -propR);
      bGrad.addColorStop(0, 'rgba(26, 22, 24, 0.30)');
      bGrad.addColorStop(0.82, 'rgba(26, 22, 24, 0.12)');
      bGrad.addColorStop(0.92, 'rgba(255, 206, 82, 0.28)');
      bGrad.addColorStop(1, 'rgba(255, 206, 82, 0.0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.lineTo(16, -propR);
      ctx.lineTo(-16, -propR);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Glossy crimson-orange engine cowling catching warm sunset glare on the right flank
    const noseGrad = ctx.createLinearGradient(cx - w * 0.15, cowlingTop, cx + w * 0.15, cowlingBottom);
    noseGrad.addColorStop(0, '#8e1706');
    noseGrad.addColorStop(0.32, '#d92c0d');
    noseGrad.addColorStop(0.62, '#ff6828');
    noseGrad.addColorStop(0.86, '#ffa24c');
    noseGrad.addColorStop(1, '#b52208');

    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.16, cowlingBottom);
    ctx.quadraticCurveTo(cx - w * 0.115, cowlingTop + 14, cx - w * 0.036, cowlingTop);
    ctx.quadraticCurveTo(cx, cowlingTop - 8, cx + w * 0.036, cowlingTop);
    ctx.quadraticCurveTo(cx + w * 0.115, cowlingTop + 14, cx + w * 0.16, cowlingBottom);
    ctx.closePath();
    ctx.fill();

    // Crisp white center racing stripe
    ctx.fillStyle = 'rgba(255, 246, 238, 0.94)';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.025, cowlingBottom);
    ctx.lineTo(cx - w * 0.008, cowlingTop - 3);
    ctx.lineTo(cx + w * 0.008, cowlingTop - 3);
    ctx.lineTo(cx + w * 0.025, cowlingBottom);
    ctx.closePath();
    ctx.fill();

    // Polished chrome spinner reflecting sunset amber
    const spinGrad = ctx.createLinearGradient(cx - 22, propY - 12, cx + 22, propY + 14);
    spinGrad.addColorStop(0, '#6a5b66');
    spinGrad.addColorStop(0.5, '#fff3dc');
    spinGrad.addColorStop(1, '#d98a4a');
    ctx.fillStyle = spinGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cowlingTop - 2, 22, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Golden clearcoat specular streak along right cowling curve
    ctx.strokeStyle = 'rgba(255, 226, 166, 0.52)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.08, cowlingTop + 26);
    ctx.quadraticCurveTo(cx + w * 0.02, cowlingTop + 2, cx + w * 0.10, cowlingTop + 28);
    ctx.stroke();
  }

  drawCanopyFrame(ctx, w, h) {
    ctx.save();
    const frameGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    frameGrad.addColorStop(0, '#171c28');
    frameGrad.addColorStop(0.5, '#2b2a38');
    frameGrad.addColorStop(1, '#12151f');

    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(-14, h * 0.65);
    ctx.quadraticCurveTo(w * 0.06, h * 0.18, w * 0.22, -16);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w + 14, h * 0.65);
    ctx.quadraticCurveTo(w * 0.94, h * 0.18, w * 0.78, -16);
    ctx.stroke();

    // Warm sunset amber rim bounce along inner canopy struts
    ctx.strokeStyle = 'rgba(255, 186, 112, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.63);
    ctx.quadraticCurveTo(w * 0.072, h * 0.19, w * 0.23, -12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.63);
    ctx.quadraticCurveTo(w * 0.928, h * 0.19, w * 0.77, -12);
    ctx.stroke();

    ctx.restore();
  }

  drawPanelBody(ctx, w, h, panelTop) {
    const cx = w * 0.5;
    const glareGrad = ctx.createLinearGradient(0, panelTop - 18, 0, panelTop + 34);
    glareGrad.addColorStop(0, '#2e2b36');
    glareGrad.addColorStop(0.45, '#191d28');
    glareGrad.addColorStop(1, '#0d111a');

    ctx.fillStyle = glareGrad;
    ctx.beginPath();
    ctx.moveTo(-24, h + 24);
    ctx.lineTo(-24, panelTop + 36);
    ctx.quadraticCurveTo(w * 0.18, panelTop - 4, cx, panelTop - 16);
    ctx.quadraticCurveTo(w * 0.82, panelTop - 4, w + 24, panelTop + 36);
    ctx.lineTo(w + 24, h + 24);
    ctx.closePath();
    ctx.fill();

    const fasciaGrad = ctx.createLinearGradient(0, panelTop + 14, 0, h);
    fasciaGrad.addColorStop(0, '#232a36');
    fasciaGrad.addColorStop(0.5, '#161c26');
    fasciaGrad.addColorStop(1, '#0e131b');

    ctx.fillStyle = fasciaGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h + 20);
    ctx.lineTo(w * 0.08, panelTop + 44);
    ctx.quadraticCurveTo(w * 0.25, panelTop + 12, cx, panelTop + 8);
    ctx.quadraticCurveTo(w * 0.75, panelTop + 12, w * 0.92, panelTop + 44);
    ctx.lineTo(w * 0.94, h + 20);
    ctx.closePath();
    ctx.fill();

    // Golden-hour rim highlight along glareshield brow
    ctx.strokeStyle = 'rgba(255, 198, 134, 0.30)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, panelTop + 36);
    ctx.quadraticCurveTo(w * 0.18, panelTop - 3, cx, panelTop - 15);
    ctx.quadraticCurveTo(w * 0.82, panelTop - 3, w + 10, panelTop + 36);
    ctx.stroke();
  }

  drawInstruments(ctx, w, h, panelTop, aircraft, state, time) {
    const cx = w * 0.5;
    const r = Math.min(w * 0.049, h * 0.088, 56);
    const row1Y = panelTop + r * 1.56;
    const row2Y = row1Y + r * 2.22;
    const dx = r * 2.52;

    const aiRoll = aircraft.roll + ((aircraft.instrumentBias && aircraft.instrumentBias.aiRollOffset) || 0);
    this.drawGaugeASI(ctx, cx - dx * 2.08, row1Y + 14, r * 0.96, aircraft.getAirspeedKt());
    this.drawGaugeAttitude(ctx, cx - dx * 1.06, row1Y + 6, r * 1.02, aiRoll, aircraft.pitch);
    this.drawGaugeAltimeter(ctx, cx + dx * 1.06, row1Y + 6, r * 1.02, aircraft.getAltitudeFt());
    this.drawGaugeVSI(ctx, cx + dx * 2.08, row1Y + 14, r * 0.96, aircraft.getIndicatedVsFpm());

    this.drawGaugeHeading(ctx, cx - dx * 1.58, row2Y - 4, r * 0.86, aircraft.getHeadingDeg());
    this.drawGaugeEngine(ctx, cx + dx * 1.58, row2Y - 4, r * 0.86, aircraft.throttle, aircraft.fuel);

    // Backlit VHF 122.8 MHz Radio Chatter Mission Bar mounted cleanly on upper glareshield brow (zero gauge overlap!)
    this.drawRadioChatterPanel(ctx, cx, panelTop - 32, state);

    // Center glareshield Warning Annunciator Bar (STALL / GEAR / THERM / FLAPS / GATE) cleanly below brow
    this.drawWarningLamps(ctx, cx, panelTop + 14, aircraft, state, time);
  }

  drawWarningLamps(ctx, cx, y, aircraft, state, time) {
    const hasDamage = state.damage && state.damage.hits.length > 0;
    const blink = Math.sin(time * 9) > -0.2;
    const stallOn = !!aircraft.stallWarning;
    const gearOn = !!aircraft.gearWarning;
    const rwyReady = state.activeGateIdx >= state.gates.length;

    const lamps = [
      { label: 'STALL', on: stallOn, activeCol: '#ff3b30', dimCol: 'rgba(255, 82, 68, 0.34)', blink: stallOn && !blink },
      { label: 'GEAR', on: gearOn || aircraft.onRunway, activeCol: gearOn ? '#ffaa2b' : '#5ad86a', dimCol: 'rgba(255, 190, 90, 0.34)', blink: false },
      { label: 'THERM', on: aircraft.inThermal, activeCol: '#48e0ff', dimCol: 'rgba(116, 206, 255, 0.28)', blink: false },
      { label: hasDamage ? 'DMG' : 'FLAPS', on: hasDamage || aircraft.flapsIndex > 0, activeCol: hasDamage ? '#ff5c38' : '#8be046', dimCol: 'rgba(155, 210, 145, 0.28)', blink: false },
      { label: rwyReady ? 'RWY 09' : 'GATE', on: true, activeCol: rwyReady ? '#5ad86a' : '#ffbe3b', dimCol: 'rgba(255, 190, 59, 0.3)', blink: false },
    ];

    const lw = 44, gap = 4;
    const total = lamps.length * lw + (lamps.length - 1) * gap;
    const x0 = cx - total * 0.5;

    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const lx = x0 + i * (lw + gap);
      const lit = l.on && !l.blink;
      ctx.fillStyle = lit ? 'rgba(16, 24, 38, 0.96)' : '#0b1019';
      ctx.strokeStyle = lit ? l.activeCol : 'rgba(150, 180, 210, 0.24)';
      ctx.lineWidth = lit ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(lx, y, lw, 19, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = lit ? l.activeCol : l.dimCol;
      ctx.beginPath();
      ctx.arc(lx + 6, y + 9.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lit ? l.activeCol : l.dimCol;
      ctx.font = '600 8.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(l.label, lx + lw * 0.5 + 3, y + 10);
    }
  }

  drawRadioChatterPanel(ctx, cx, y, state) {
    const bw = 318, bh = 36;
    const bx = cx - bw * 0.5;

    ctx.fillStyle = 'rgba(7, 18, 34, 0.92)';
    ctx.strokeStyle = 'rgba(126, 212, 255, 0.50)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, y, bw, bh, 7);
    ctx.fill();
    ctx.stroke();

    const freq = 'COM 122.8 MHz';
    const callsign = (state.radio && state.radio.speaker) || 'CKR TOWER';
    const text = (state.radio && state.radio.text) || 'Coral-1 cleared Gate 03. Ghost rival ahead!';

    ctx.fillStyle = '#ffbe3b';
    ctx.font = '600 9.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${freq} \u00B7 ${callsign}`, bx + 10, y + 5);

    ctx.fillStyle = '#5ad86a';
    ctx.beginPath();
    ctx.arc(bx + bw - 10, y + 9, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e4f5ff';
    ctx.font = '500 10.5px system-ui, -apple-system, sans-serif';
    const trimmed = text.length > 50 ? `${text.slice(0, 49)}\u2026` : text;
    ctx.fillText(trimmed, bx + 10, y + 18);
  }

  drawBezel(ctx, x, y, r, title) {
    const bez = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    bez.addColorStop(0, '#6a6572');
    bez.addColorStop(0.5, '#252c38');
    bez.addColorStop(1, '#11161f');
    ctx.fillStyle = bez;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.fill();

    const dial = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    dial.addColorStop(0, '#132740');
    dial.addColorStop(0.78, '#0b182a');
    dial.addColorStop(1, '#07101c');
    ctx.fillStyle = dial;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 198, 118, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    if (title) {
      ctx.fillStyle = 'rgba(192, 224, 248, 0.86)';
      ctx.font = `600 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, x, y - r * 0.34);
    }
  }

  drawNeedle(ctx, x, y, len, angleRad, color = '#ff8b3d', width = 2.6) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-len * 0.22, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.fillStyle = '#e2ecf5';
    ctx.beginPath();
    ctx.arc(0, 0, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawGaugeASI(ctx, x, y, r, speedKt) {
    this.drawBezel(ctx, x, y, r, 'AIRSPEED');
    const startA = -Math.PI * 0.75;
    const span = Math.PI * 1.5;
    const toA = (kt) => startA + clamp((kt - 30) / 160, 0, 1) * span;

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#5ad86a';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(55), toA(145));
    ctx.stroke();
    ctx.strokeStyle = '#ffbe3b';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(145), toA(170));
    ctx.stroke();
    ctx.strokeStyle = '#ff5436';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(170), toA(190));
    ctx.stroke();

    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.16)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let kt = 40; kt <= 180; kt += 20) {
      const a = toA(kt);
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + ca * r * 0.74, y + sa * r * 0.74);
      ctx.lineTo(x + ca * r * 0.89, y + sa * r * 0.89);
      ctx.stroke();
      ctx.fillText(String(kt), x + ca * r * 0.58, y + sa * r * 0.58);
    }

    ctx.fillStyle = '#07111e';
    ctx.strokeStyle = 'rgba(116, 206, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.34, y + r * 0.24, r * 0.68, r * 0.26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#48e0ff';
    ctx.font = `600 ${Math.round(r * 0.18)}px ui-monospace, monospace`;
    ctx.fillText(`${Math.round(speedKt)} KT`, x, y + r * 0.375);

    this.drawNeedle(ctx, x, y, r * 0.76, toA(speedKt), '#ffffff', 2.8);
  }

  drawGaugeAttitude(ctx, x, y, r, roll, pitch) {
    this.drawBezel(ctx, x, y, r, null);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 3, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(x, y);
    ctx.rotate(-roll);
    const pitchPx = clamp(pitch / DEG, -32, 32) * (r * 0.025);

    ctx.fillStyle = '#1b82d6';
    ctx.fillRect(-r * 1.6, -r * 1.8 + pitchPx, r * 3.2, r * 1.8);
    ctx.fillStyle = '#8b5b34';
    ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.8);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.4, pitchPx);
    ctx.lineTo(r * 1.4, pitchPx);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    for (let deg = -20; deg <= 20; deg += 10) {
      if (deg === 0) continue;
      const py = pitchPx - deg * (r * 0.025);
      const hw = deg % 20 === 0 ? r * 0.34 : r * 0.20;
      ctx.beginPath();
      ctx.moveTo(-hw, py);
      ctx.lineTo(hw, py);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.46, y);
    ctx.lineTo(x - r * 0.16, y);
    ctx.lineTo(x - r * 0.16, y + 6);
    ctx.moveTo(x + r * 0.46, y);
    ctx.lineTo(x + r * 0.16, y);
    ctx.lineTo(x + r * 0.16, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#ffbe3b';
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGaugeAltimeter(ctx, x, y, r, altFt) {
    this.drawBezel(ctx, x, y, r, 'ALTITUDE');
    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.18)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + ca * r * 0.76, y + sa * r * 0.76);
      ctx.lineTo(x + ca * r * 0.90, y + sa * r * 0.90);
      ctx.stroke();
      ctx.fillText(String(i), x + ca * r * 0.60, y + sa * r * 0.60);
    }

    ctx.fillStyle = '#07111e';
    ctx.strokeStyle = 'rgba(116, 206, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.40, y + r * 0.22, r * 0.80, r * 0.28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#48e0ff';
    ctx.font = `600 ${Math.round(r * 0.20)}px ui-monospace, monospace`;
    ctx.fillText(`${Math.round(altFt)}`, x, y + r * 0.36);

    const a1000 = -Math.PI * 0.5 + ((altFt / 10000) % 1) * Math.PI * 2;
    const a100 = -Math.PI * 0.5 + ((altFt / 1000) % 1) * Math.PI * 2;
    this.drawNeedle(ctx, x, y, r * 0.52, a1000, '#ffbe3b', 3.6);
    this.drawNeedle(ctx, x, y, r * 0.78, a100, '#ffffff', 2.4);
  }

  drawGaugeVSI(ctx, x, y, r, vsFpm) {
    this.drawBezel(ctx, x, y, r, 'VERT SPD');
    const toA = (fpm) => Math.PI + clamp(fpm / 2000, -1, 1) * Math.PI * 0.82;

    ctx.strokeStyle = 'rgba(72, 224, 255, 0.75)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, Math.PI, toA(1500));
    ctx.stroke();

    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.16)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const val of [-15, -10, -5, 0, 5, 10, 15]) {
      const a = toA(val * 100);
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.82)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + ca * r * 0.74, y + sa * r * 0.74);
      ctx.lineTo(x + ca * r * 0.88, y + sa * r * 0.88);
      ctx.stroke();
      ctx.fillText(String(Math.abs(val)), x + ca * r * 0.58, y + sa * r * 0.58);
    }

    const sign = vsFpm >= 0 ? '+' : '';
    ctx.fillStyle = '#07111e';
    ctx.strokeStyle = 'rgba(116, 206, 255, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.24, y + r * 0.16, r * 0.56, r * 0.25, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = vsFpm >= 180 ? '#48e0ff' : '#ffbe3b';
    ctx.font = `600 ${Math.round(r * 0.17)}px ui-monospace, monospace`;
    ctx.fillText(`${sign}${Math.round(vsFpm / 10) * 10}`, x + r * 0.04, y + r * 0.29);

    this.drawNeedle(ctx, x, y, r * 0.74, toA(vsFpm), vsFpm >= 180 ? '#48e0ff' : '#ffffff', 2.6);
  }

  drawGaugeHeading(ctx, x, y, r, hdgDeg) {
    this.drawBezel(ctx, x, y, r, null);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-hdgDeg * DEG);
    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.21)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labels = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let d = 0; d < 360; d += 30) {
      const a = (d - 90) * DEG;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.75)';
      ctx.lineWidth = d % 90 === 0 ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(ca * r * 0.78, sa * r * 0.78);
      ctx.lineTo(ca * r * 0.90, sa * r * 0.90);
      ctx.stroke();
      if (labels[d]) {
        ctx.fillStyle = d === 0 ? '#ffbe3b' : '#e8f5ff';
        ctx.fillText(labels[d], ca * r * 0.58, sa * r * 0.58);
      }
    }
    ctx.restore();

    ctx.fillStyle = '#ffbe3b';
    ctx.beginPath();
    ctx.moveTo(x, y - r + 2);
    ctx.lineTo(x - 5, y - r + 10);
    ctx.lineTo(x + 5, y - r + 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ff6238';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x, y + 10);
    ctx.moveTo(x - 12, y - 1);
    ctx.lineTo(x + 12, y - 1);
    ctx.moveTo(x - 5, y + 8);
    ctx.lineTo(x + 5, y + 8);
    ctx.stroke();
  }

  drawGaugeEngine(ctx, x, y, r, throttle, fuel) {
    this.drawBezel(ctx, x, y, r, 'THR / FUEL');
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    ctx.strokeStyle = '#ff6a38';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.72, lerp(Math.PI * 0.72, Math.PI * 1.28, throttle));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
    ctx.strokeStyle = fuel < 0.22 ? '#ff4a36' : '#6be0ff';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.28 - fuel * Math.PI * 0.56, Math.PI * 0.28);
    ctx.stroke();

    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.21)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(throttle * 100)}%`, x, y + 2);
    ctx.fillStyle = '#8ce2ff';
    ctx.font = `600 ${Math.round(r * 0.18)}px ui-monospace, monospace`;
    ctx.fillText(`F ${Math.round(fuel * 100)}%`, x, y + r * 0.38);
  }

  drawControlYoke(ctx, w, h, panelTop, aircraft) {
    const cx = w * 0.5;
    const pitchPull = clamp(aircraft.pitchInput * 1.15 + aircraft.pitch * 0.5, -1, 1);
    const yokeScale = 1 + pitchPull * 0.08;
    const yokeY = h * 0.892 + pitchPull * 18;
    const yokeRot = clamp(aircraft.roll * 0.85 + aircraft.rollInput * 0.45, -0.92, 0.92);

    const shaftGrad = ctx.createLinearGradient(cx - 12, 0, cx + 12, 0);
    shaftGrad.addColorStop(0, '#2a3440');
    shaftGrad.addColorStop(0.45, '#d6dee8');
    shaftGrad.addColorStop(0.75, '#596778');
    shaftGrad.addColorStop(1, '#1e2630');
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(cx - 11, panelTop + 98, 22, yokeY - (panelTop + 92));

    ctx.fillStyle = '#141a22';
    ctx.beginPath();
    ctx.ellipse(cx, panelTop + 100, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, yokeY);
    ctx.scale(yokeScale, yokeScale);
    ctx.rotate(yokeRot);

    const span = Math.min(w * 0.138, 174);

    ctx.save();
    ctx.translate(0, 11);
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.58)';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, -66);
    ctx.quadraticCurveTo(-span * 1.05, 8, -span * 0.64, 16);
    ctx.lineTo(span * 0.64, 16);
    ctx.quadraticCurveTo(span * 1.05, 8, span, -66);
    ctx.stroke();
    ctx.restore();

    const gripGrad = ctx.createLinearGradient(0, -80, 0, 30);
    gripGrad.addColorStop(0, '#3e4756');
    gripGrad.addColorStop(0.45, '#202632');
    gripGrad.addColorStop(1, '#10151d');

    ctx.strokeStyle = gripGrad;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, -70);
    ctx.quadraticCurveTo(-span * 1.06, 6, -span * 0.64, 14);
    ctx.lineTo(span * 0.64, 14);
    ctx.quadraticCurveTo(span * 1.06, 6, span, -70);
    ctx.stroke();

    // Warm sunset specular glint along yoke top rim
    ctx.strokeStyle = 'rgba(255, 208, 152, 0.28)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-span + 4, -70);
    ctx.quadraticCurveTo(-span * 0.98, -2, -span * 0.62, 4);
    ctx.lineTo(span * 0.62, 4);
    ctx.quadraticCurveTo(span * 0.98, -2, span - 4, -70);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(12, 16, 22, 0.65)';
    ctx.lineWidth = 2.4;
    for (const side of [-1, 1]) {
      for (let g = 0; g < 5; g++) {
        const gy = -54 + g * 12;
        ctx.beginPath();
        ctx.moveTo(side * (span - 9), gy);
        ctx.lineTo(side * (span + 9), gy + 2);
        ctx.stroke();
      }
    }

    // Left red PTT radio switch & right cyan trim cap
    ctx.fillStyle = '#e53d1e';
    ctx.beginPath();
    ctx.arc(-span, -66, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#48e0ff';
    ctx.beginPath();
    ctx.arc(span, -66, 6.2, 0, Math.PI * 2);
    ctx.fill();

    const hubGrad = ctx.createRadialGradient(-8, 6, 4, 0, 14, 40);
    hubGrad.addColorStop(0, '#364354');
    hubGrad.addColorStop(1, '#141b24');
    ctx.fillStyle = hubGrad;
    ctx.strokeStyle = 'rgba(255, 198, 118, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-40, -14, 80, 54, 15);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 12, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8f5ff';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CKR', 0, 12.5);

    ctx.restore();
  }
}
