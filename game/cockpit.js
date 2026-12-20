// High-craft first-person cockpit interior renderer.
// Draws canopy frame, glossy red-orange cowling nose & blurred prop ahead,
// brushed charcoal glareshield, 6 lit round analog instruments, annunciators,
// and an articulated aerobatic control yoke moving live with bank and pitch.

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

    // Subtle cockpit head-bob, G-shift & live fault/damage prop vibration
    const vib = (aircraft.vibration || 0) * 1.1;
    const shiftX = -aircraft.rollInput * 10 + Math.sin(time * 37) * vib;
    const shiftY = aircraft.pitchInput * 8 + Math.sin(time * 9) * (0.4 + aircraft.throttle * 0.7) + Math.cos(time * 43) * vib;

    ctx.save();
    ctx.translate(shiftX, shiftY);

    // 1. Visible Glossy Red-Orange Cowling Nose & Spinning Prop ahead of windscreen
    this.drawNoseAndProp(ctx, w, h, aircraft, time);

    // 2. Curved Canopy Frame Bow & Side Struts (keeping huge sunlit forward view)
    this.drawCanopyFrame(ctx, w, h);

    // 3. Sculpted Glareshield & Brushed Gunmetal Instrument Panel
    const panelTop = h * 0.615;
    this.drawPanelBody(ctx, w, h, panelTop);

    // 4. Six Lit Round Analog Flight Gauges wired to live telemetry
    this.drawInstruments(ctx, w, h, panelTop, aircraft, state);

    // 5. Articulated Control Yoke / Stick (kemudi) moving with bank & pitch
    this.drawControlYoke(ctx, w, h, panelTop, aircraft);

    ctx.restore();
  }

  drawNoseAndProp(ctx, w, h, aircraft, time) {
    const cx = w * 0.5;
    const cowlingTop = h * 0.528;
    const cowlingBottom = h * 0.65;

    // Translucent spinning propeller blur disc & subtle rotating blade streaks
    const propY = cowlingTop - h * 0.012;
    const propR = Math.min(w, h) * 0.205;
    ctx.save();
    const discGrad = ctx.createRadialGradient(cx, propY, propR * 0.08, cx, propY, propR);
    discGrad.addColorStop(0, 'rgba(30, 38, 48, 0.24)');
    discGrad.addColorStop(0.55, 'rgba(220, 238, 255, 0.14)');
    discGrad.addColorStop(0.88, 'rgba(255, 224, 96, 0.18)');
    discGrad.addColorStop(1, 'rgba(255, 224, 96, 0.0)');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(cx, propY, propR, 0, Math.PI * 2);
    ctx.fill();

    // Animated blurred propeller blades
    ctx.translate(cx, propY);
    for (let i = 0; i < 3; i++) {
      const a = aircraft.propAngle * 0.45 + (i * Math.PI * 2) / 3 + time * 18;
      ctx.save();
      ctx.rotate(a);
      const bGrad = ctx.createLinearGradient(0, 0, 0, -propR);
      bGrad.addColorStop(0, 'rgba(28, 32, 38, 0.26)');
      bGrad.addColorStop(0.82, 'rgba(28, 32, 38, 0.12)');
      bGrad.addColorStop(0.92, 'rgba(255, 214, 70, 0.24)');
      bGrad.addColorStop(1, 'rgba(255, 214, 70, 0.0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.lineTo(15, -propR);
      ctx.lineTo(-15, -propR);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Glossy red-orange engine cowling nose curving forward
    const noseGrad = ctx.createLinearGradient(cx - w * 0.14, cowlingTop, cx + w * 0.14, cowlingBottom);
    noseGrad.addColorStop(0, '#c7300e');
    noseGrad.addColorStop(0.35, '#f24c1d');
    noseGrad.addColorStop(0.55, '#ff773d');
    noseGrad.addColorStop(0.85, '#df3b14');
    noseGrad.addColorStop(1, '#9d2108');

    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.155, cowlingBottom);
    ctx.quadraticCurveTo(cx - w * 0.115, cowlingTop + 14, cx - w * 0.036, cowlingTop);
    ctx.quadraticCurveTo(cx, cowlingTop - 8, cx + w * 0.036, cowlingTop);
    ctx.quadraticCurveTo(cx + w * 0.115, cowlingTop + 14, cx + w * 0.155, cowlingBottom);
    ctx.closePath();
    ctx.fill();

    // Crisp white center racing stripes down the cowling
    ctx.fillStyle = 'rgba(250, 252, 255, 0.94)';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.026, cowlingBottom);
    ctx.lineTo(cx - w * 0.008, cowlingTop - 3);
    ctx.lineTo(cx + w * 0.008, cowlingTop - 3);
    ctx.lineTo(cx + w * 0.026, cowlingBottom);
    ctx.closePath();
    ctx.fill();

    // Chrome spinner tip peeking over nose
    const spinGrad = ctx.createLinearGradient(cx - 22, propY - 12, cx + 22, propY + 14);
    spinGrad.addColorStop(0, '#78889a');
    spinGrad.addColorStop(0.45, '#f5f9ff');
    spinGrad.addColorStop(1, '#4c5b6b');
    ctx.fillStyle = spinGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cowlingTop - 2, 22, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Sunlit clearcoat specular highlight across cowling curve
    ctx.strokeStyle = 'rgba(255, 240, 214, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.09, cowlingTop + 26);
    ctx.quadraticCurveTo(cx, cowlingTop + 3, cx + w * 0.09, cowlingTop + 26);
    ctx.stroke();
  }

  drawCanopyFrame(ctx, w, h) {
    // Sleek overhead canopy arch & A-pillar struts framing the tropical horizon
    ctx.save();
    const frameGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    frameGrad.addColorStop(0, '#18222f');
    frameGrad.addColorStop(0.5, '#273445');
    frameGrad.addColorStop(1, '#111822');

    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';

    // Left A-pillar strut
    ctx.beginPath();
    ctx.moveTo(-14, h * 0.66);
    ctx.quadraticCurveTo(w * 0.06, h * 0.18, w * 0.22, -16);
    ctx.stroke();

    // Right A-pillar strut
    ctx.beginPath();
    ctx.moveTo(w + 14, h * 0.66);
    ctx.quadraticCurveTo(w * 0.94, h * 0.18, w * 0.78, -16);
    ctx.stroke();

    // Subtle specular rim on canopy frame tubes
    ctx.strokeStyle = 'rgba(176, 218, 255, 0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.64);
    ctx.quadraticCurveTo(w * 0.072, h * 0.19, w * 0.23, -12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.64);
    ctx.quadraticCurveTo(w * 0.928, h * 0.19, w * 0.77, -12);
    ctx.stroke();

    // Subtle curved glass glint near upper corners
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.08);
    ctx.quadraticCurveTo(w * 0.24, h * 0.05, w * 0.34, h * 0.07);
    ctx.stroke();

    ctx.restore();
  }

  drawPanelBody(ctx, w, h, panelTop) {
    const cx = w * 0.5;

    // Sculpted arched leatherette glareshield brow
    const glareGrad = ctx.createLinearGradient(0, panelTop - 18, 0, panelTop + 34);
    glareGrad.addColorStop(0, '#2a333f');
    glareGrad.addColorStop(0.45, '#19202a');
    glareGrad.addColorStop(1, '#0e131a');

    ctx.fillStyle = glareGrad;
    ctx.beginPath();
    ctx.moveTo(-24, h + 24);
    ctx.lineTo(-24, panelTop + 36);
    ctx.quadraticCurveTo(w * 0.18, panelTop - 4, cx, panelTop - 16);
    ctx.quadraticCurveTo(w * 0.82, panelTop - 4, w + 24, panelTop + 36);
    ctx.lineTo(w + 24, h + 24);
    ctx.closePath();
    ctx.fill();

    // Main brushed dark-slate avionics fascia inset
    const fasciaGrad = ctx.createLinearGradient(0, panelTop + 14, 0, h);
    fasciaGrad.addColorStop(0, '#232c38');
    fasciaGrad.addColorStop(0.5, '#171e27');
    fasciaGrad.addColorStop(1, '#10151c');

    ctx.fillStyle = fasciaGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h + 20);
    ctx.lineTo(w * 0.08, panelTop + 44);
    ctx.quadraticCurveTo(w * 0.25, panelTop + 12, cx, panelTop + 8);
    ctx.quadraticCurveTo(w * 0.75, panelTop + 12, w * 0.92, panelTop + 44);
    ctx.lineTo(w * 0.94, h + 20);
    ctx.closePath();
    ctx.fill();

    // Crisp rim highlight along glareshield lip
    ctx.strokeStyle = 'rgba(182, 214, 245, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, panelTop + 36);
    ctx.quadraticCurveTo(w * 0.18, panelTop - 3, cx, panelTop - 15);
    ctx.quadraticCurveTo(w * 0.82, panelTop - 3, w + 10, panelTop + 36);
    ctx.stroke();

    // Small center-top magnetic compass housing mounted above glareshield
    ctx.fillStyle = '#151c26';
    ctx.strokeStyle = 'rgba(155, 204, 245, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 28, panelTop - 38, 56, 25, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#091524';
    ctx.beginPath();
    ctx.roundRect(cx - 22, panelTop - 33, 44, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#48e0ff';
    ctx.font = '600 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MAG', cx, panelTop - 25.5);
  }

  drawInstruments(ctx, w, h, panelTop, aircraft, state) {
    const cx = w * 0.5;
    const r = Math.min(w * 0.052, h * 0.094, 62);
    const row1Y = panelTop + r * 1.48;
    const row2Y = row1Y + r * 2.25;
    const dx = r * 2.32;

    // Classic 6-pack layout with clear space in bottom center for the control yoke!
    // Left cluster: ASI, Attitude, Heading
    // Right cluster: Altimeter, VSI, Engine/Fuel + Lit Annunciator Bar
    const aiRoll = aircraft.roll + ((aircraft.instrumentBias && aircraft.instrumentBias.aiRollOffset) || 0);
    this.drawGaugeASI(ctx, cx - dx * 2.15, row1Y + 14, r * 0.96, aircraft.getAirspeedKt());
    this.drawGaugeAttitude(ctx, cx - dx * 1.08, row1Y + 4, r * 1.04, aiRoll, aircraft.pitch);
    this.drawGaugeAltimeter(ctx, cx + dx * 1.08, row1Y + 4, r * 1.04, aircraft.getAltitudeFt());
    this.drawGaugeVSI(ctx, cx + dx * 2.15, row1Y + 14, r * 0.96, aircraft.getIndicatedVsFpm());

    // Lower outboard gauges (flanking the control yoke column)
    this.drawGaugeHeading(ctx, cx - dx * 1.62, row2Y - 6, r * 0.88, aircraft.getHeadingDeg());
    this.drawGaugeEngine(ctx, cx + dx * 1.62, row2Y - 6, r * 0.88, aircraft.throttle, aircraft.fuel);

    // Center upper backlit annunciator strip right above the yoke
    this.drawAnnunciators(ctx, cx, panelTop + 42, aircraft, state);
  }

  drawBezel(ctx, x, y, r, title) {
    // Outer machined aluminum bezel
    const bez = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    bez.addColorStop(0, '#5a6878');
    bez.addColorStop(0.5, '#252f3b');
    bez.addColorStop(1, '#121820');
    ctx.fillStyle = bez;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.fill();

    // Inner backlit dark sapphire-charcoal dial face
    const dial = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    dial.addColorStop(0, '#132740');
    dial.addColorStop(0.78, '#0b182a');
    dial.addColorStop(1, '#07101c');
    ctx.fillStyle = dial;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Soft backlit cyan rim glow inside dial
    ctx.strokeStyle = 'rgba(84, 214, 255, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    if (title) {
      ctx.fillStyle = 'rgba(170, 214, 245, 0.82)';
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
    ctx.fillStyle = '#d8e4f0';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawGaugeASI(ctx, x, y, r, speedKt) {
    this.drawBezel(ctx, x, y, r, 'AIRSPEED');
    const startA = -Math.PI * 0.75;
    const span = Math.PI * 1.5;
    const toA = (kt) => startA + clamp((kt - 30) / 150, 0, 1) * span;

    // Color speed arcs (green cruise, yellow caution, red Vne)
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#5ad86a';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(55), toA(135));
    ctx.stroke();
    ctx.strokeStyle = '#ffbe3b';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(135), toA(162));
    ctx.stroke();
    ctx.strokeStyle = '#ff5436';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, toA(162), toA(180));
    ctx.stroke();

    // Ticks & numerals (spaced cleanly away from the center digital pill)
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

    // Crisp recessed digital readout pill in lower clear space (zero overlap with ticks)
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

    // Sky & earth halves
    ctx.fillStyle = '#1b82d6';
    ctx.fillRect(-r * 1.6, -r * 1.8 + pitchPx, r * 3.2, r * 1.8);
    ctx.fillStyle = '#8b5b34';
    ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.8);

    // Horizon line & pitch ladder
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

    // Fixed glowing orange miniature aircraft reference bars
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
    ctx.font = `600 ${Math.round(r * 0.19)}px ui-monospace, monospace`;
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

    // Digital alt window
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
    // Left-origin zero at 9 o'clock (-PI), +2000 top-right, -2000 bottom-right
    const toA = (fpm) => Math.PI + clamp(fpm / 2000, -1, 1) * Math.PI * 0.82;

    // Thermal positive lift cyan highlight arc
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

    // Lubber triangle at top & aircraft icon in center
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
    // Left arc = throttle, Right arc = fuel
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
    ctx.strokeStyle = '#48e0ff';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.72, lerp(Math.PI * 0.72, Math.PI * 1.28, throttle));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
    ctx.strokeStyle = fuel < 0.22 ? '#ff6238' : '#8be046';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, Math.PI * 0.28 - fuel * Math.PI * 0.56, Math.PI * 0.28);
    ctx.stroke();

    ctx.fillStyle = '#e8f5ff';
    ctx.font = `600 ${Math.round(r * 0.21)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(throttle * 100)}%`, x, y + 2);
    ctx.fillStyle = '#8be046';
    ctx.font = `600 ${Math.round(r * 0.18)}px ui-monospace, monospace`;
    ctx.fillText(`F ${Math.round(fuel * 100)}%`, x, y + r * 0.38);
  }

  drawAnnunciators(ctx, cx, y, aircraft, state) {
    const hasDamage = state.damage && state.damage.hits.length > 0;
    const lamps = [
      { label: 'GATE', on: state.activeGateIdx < state.gates.length, col: '#ffbe3b' },
      { label: 'THERM', on: aircraft.inThermal, col: '#48e0ff' },
      { label: hasDamage ? 'DMG' : 'FLAPS', on: hasDamage || aircraft.flapsIndex > 0, col: hasDamage ? '#ff6238' : '#8be046' },
      { label: state.replay && state.replay.playing ? 'REPLAY' : 'RWY 09', on: (state.replay && state.replay.playing) || state.activeGateIdx >= state.gates.length, col: '#5ad86a' },
    ];
    const w = 52, gap = 6;
    const total = lamps.length * w + (lamps.length - 1) * gap;
    const x0 = cx - total * 0.5;
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const lx = x0 + i * (w + gap);
      ctx.fillStyle = l.on ? 'rgba(10, 32, 54, 0.96)' : '#0c131d';
      ctx.strokeStyle = l.on ? l.col : 'rgba(150, 180, 210, 0.22)';
      ctx.lineWidth = l.on ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(lx, y, w, 20, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = l.on ? l.col : 'rgba(140, 165, 190, 0.35)';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(l.label, lx + w * 0.5, y + 10.5);
    }
  }

  drawControlYoke(ctx, w, h, panelTop, aircraft) {
    const cx = w * 0.5;
    // Pitching forward pushes yoke into panel (smaller scale, slightly higher); pulling back brings it closer
    const pitchPull = clamp(aircraft.pitchInput * 1.15 + aircraft.pitch * 0.5, -1, 1);
    const yokeScale = 1 + pitchPull * 0.08;
    const yokeY = h * 0.878 + pitchPull * 20;
    const yokeRot = clamp(aircraft.roll * 0.85 + aircraft.rollInput * 0.45, -0.92, 0.92);

    // Chrome control shaft extending from panel recess to yoke hub
    const shaftGrad = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
    shaftGrad.addColorStop(0, '#2a3440');
    shaftGrad.addColorStop(0.42, '#c8d6e6');
    shaftGrad.addColorStop(0.75, '#596778');
    shaftGrad.addColorStop(1, '#1e2630');
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(cx - 12, panelTop + 88, 24, yokeY - (panelTop + 82));

    // Rubber dust boot where shaft meets panel
    ctx.fillStyle = '#141a22';
    ctx.beginPath();
    ctx.ellipse(cx, panelTop + 92, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, yokeY);
    ctx.scale(yokeScale, yokeScale);
    ctx.rotate(yokeRot);

    const span = Math.min(w * 0.145, 184);

    // Soft cast shadow behind yoke
    ctx.save();
    ctx.translate(0, 12);
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.55)';
    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, -68);
    ctx.quadraticCurveTo(-span * 1.05, 8, -span * 0.65, 16);
    ctx.lineTo(span * 0.65, 16);
    ctx.quadraticCurveTo(span * 1.05, 8, span, -68);
    ctx.stroke();
    ctx.restore();

    // Sculpted dark matte-rubber aviation yoke horns (M-wing / Ram-horn ergonomics)
    const gripGrad = ctx.createLinearGradient(0, -84, 0, 32);
    gripGrad.addColorStop(0, '#3a4656');
    gripGrad.addColorStop(0.45, '#202833');
    gripGrad.addColorStop(1, '#11161e');

    ctx.strokeStyle = gripGrad;
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, -72);
    ctx.quadraticCurveTo(-span * 1.06, 6, -span * 0.64, 14);
    ctx.lineTo(span * 0.64, 14);
    ctx.quadraticCurveTo(span * 1.06, 6, span, -72);
    ctx.stroke();

    // Specular edge highlight along upper contour of yoke
    ctx.strokeStyle = 'rgba(182, 214, 245, 0.24)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-span + 4, -72);
    ctx.quadraticCurveTo(-span * 0.98, -2, -span * 0.62, 4);
    ctx.lineTo(span * 0.62, 4);
    ctx.quadraticCurveTo(span * 0.98, -2, span - 4, -72);
    ctx.stroke();

    // Textured grip ridges on left & right horns
    ctx.strokeStyle = 'rgba(12, 16, 22, 0.65)';
    ctx.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      for (let g = 0; g < 5; g++) {
        const gy = -56 + g * 12;
        ctx.beginPath();
        ctx.moveTo(side * (span - 9), gy);
        ctx.lineTo(side * (span + 9), gy + 2);
        ctx.stroke();
      }
    }

    // Red aerobatic PTT / trim thumb switch on left horn & cyan AP/trim cap on right horn
    ctx.fillStyle = '#e53d1e';
    ctx.beginPath();
    ctx.arc(-span, -68, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#48e0ff';
    ctx.beginPath();
    ctx.arc(span, -68, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Center yoke hub cap with Coral Keys emblem
    const hubGrad = ctx.createRadialGradient(-8, 6, 4, 0, 14, 42);
    hubGrad.addColorStop(0, '#364354');
    hubGrad.addColorStop(1, '#141b24');
    ctx.fillStyle = hubGrad;
    ctx.strokeStyle = 'rgba(160, 212, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-42, -16, 84, 58, 16);
    ctx.fill();
    ctx.stroke();

    // Golden rally ring badge inside yoke center
    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 12, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8f5ff';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CKR', 0, 12.5);

    ctx.restore();
  }
}
