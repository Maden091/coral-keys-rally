// Avionics HUD renderer, scrolling heading tape, circular attitude indicator,
// course chart SVG builder, and landing debrief presentation.

import { DEG, clamp, projectToScreen } from './math.js';
import { ROUTES, RUNWAY } from './world.js';

export class HudController {
  constructor() {
    this.hudLayer = document.getElementById('hud-layer');
    this.titleScreen = document.getElementById('title-screen');
    this.debriefScreen = document.getElementById('debrief-screen');

    this.courseNameEl = document.getElementById('hud-course-name');
    this.gateEl = document.getElementById('hud-gate');
    this.chainEl = document.getElementById('hud-chain');
    this.thermalRowEl = document.getElementById('hud-thermal-row');
    this.thermalValEl = document.getElementById('hud-thermal-val');
    this.scoreEl = document.getElementById('hud-score');
    this.timeEl = document.getElementById('hud-time');
    this.windEl = document.getElementById('hud-wind');
    this.spdEl = document.getElementById('hud-spd');
    this.thrEl = document.getElementById('hud-thr');
    this.barThr = document.getElementById('bar-thr');
    this.fuelEl = document.getElementById('hud-fuel');
    this.barFuel = document.getElementById('bar-fuel');
    this.altEl = document.getElementById('hud-alt');
    this.vsEl = document.getElementById('hud-vs');
    this.flapsBtn = document.getElementById('btn-flaps');
    this.camBtn = document.getElementById('btn-cam');
    this.attitudeWrap = document.getElementById('attitude-wrap');
    this.toastEl = document.getElementById('event-toast');
    this.waypointCue = document.getElementById('waypoint-cue');

    this.hdgCanvas = document.getElementById('hdg-canvas');
    this.hdgCtx = this.hdgCanvas.getContext('2d');
    this.attCanvas = document.getElementById('attitude-canvas');
    this.attCtx = this.attCanvas.getContext('2d');

    this.routeMapSvg = document.getElementById('route-map-svg');
    this.routeMapDist = document.getElementById('route-map-dist');
    this.titleBest = document.getElementById('title-best');
    this.missionGrid = document.getElementById('mission-grid');
    this.sortieCodeEl = document.getElementById('sortie-code');
    this.sortieMetaEl = document.getElementById('sortie-meta');
    this.missionGoalTag = document.getElementById('mission-goal-tag');
    this.missionDescEl = document.getElementById('mission-desc');
    this.faultsLineEl = document.getElementById('faults-line');
    this.footnoteEl = document.getElementById('hud-footnote');

    this.toastTimer = 0;
  }

  renderSortieMenu(sortie, activeFaults, missionKinds, totalSorties, faultPoolCount) {
    this.sortieCodeEl.textContent = `SORTIE #${String(sortie.number).padStart(4, '0')} / ${totalSorties}`;
    this.sortieMetaEl.textContent = `${sortie.course.label} \u00B7 ${sortie.wind.label} \u00B7 ${sortie.airframe.label}`;
    this.missionGoalTag.textContent = sortie.mission.goalLabel;
    this.missionDescEl.textContent = sortie.mission.summary;

    if (activeFaults.length === 0) {
      this.faultsLineEl.textContent = `Field check (${faultPoolCount} faults): Clean airframe`;
    } else {
      const list = activeFaults.map((f) => `${f.id} ${f.name}`).join(' · ');
      this.faultsLineEl.textContent = `Field check (${faultPoolCount} faults): ${list}`;
    }

    document.querySelectorAll('#course-pills .course-pill').forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.courseIdx) === sortie.courseIdx);
    });

    this.missionGrid.innerHTML = missionKinds
      .map((m) => `
        <button class="mission-chip${m.id === sortie.mission.id ? ' selected' : ''}" data-mission="${m.id}" type="button">
          <div class="mission-chip-name">${m.name}</div>
          <div class="mission-chip-tag">${m.tag}</div>
        </button>
      `)
      .join('');
  }

  setMode(mode) {
    this.hudLayer.classList.toggle('hidden', mode !== 'playing');
    this.titleScreen.classList.toggle('hidden', mode !== 'title');
    this.debriefScreen.classList.toggle('hidden', mode !== 'debrief');
  }

  setCameraMode(camMode) {
    this.camBtn.textContent = camMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
    // Hide the floating circular HUD attitude widget in cockpit mode so the
    // cockpit's own 6-pack gauges and animated control yoke stay unobstructed.
    this.attitudeWrap.style.display = camMode === 'cockpit' ? 'none' : 'flex';
  }

  showToast(text, ptsText = '', duration = 1.9) {
    this.toastEl.innerHTML = ptsText
      ? `${text}<span class="toast-pts">${ptsText}</span>`
      : text;
    this.toastEl.classList.add('show');
    this.toastTimer = duration;
  }

  renderRouteChart(routeId) {
    const route = ROUTES[routeId] || ROUTES.rally;
    this.routeMapDist.textContent = `${route.distNm} \u00B7 RWY 09`;

    // Project world XZ (-260..340, -370..130) into 380x96 SVG viewBox
    const px = (x) => ((x + 260) / 620) * 350 + 15;
    const py = (z) => ((z + 370) / 510) * 78 + 9;

    const pts = route.gates.map((g) => [px(g.pos[0]), py(g.pos[2])]);
    const rwStart = [px(RUNWAY.start[0]), py(RUNWAY.start[2])];
    const rwEnd = [px(RUNWAY.end[0]), py(RUNWAY.end[2])];

    const polyPoints = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const lastPt = pts[pts.length - 1];

    const thermalCircles = route.thermals
      .map((t) => `<circle cx="${px(t.pos[0]).toFixed(1)}" cy="${py(t.pos[2]).toFixed(1)}" r="8" fill="rgba(72,224,255,0.16)" stroke="rgba(72,224,255,0.55)" stroke-width="1"/>`)
      .join('');

    const gateDots = pts
      .map((p, i) => `
        <circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="#091e3a" stroke="#ffbe3b" stroke-width="2"/>
        <text x="${p[0].toFixed(1)}" y="${(p[1] - 7.5).toFixed(1)}" fill="#a8cce8" font-size="8" text-anchor="middle" font-family="ui-monospace,monospace">${i + 1}</text>
      `)
      .join('');

    this.routeMapSvg.innerHTML = `
      <ellipse cx="265" cy="52" rx="88" ry="34" fill="rgba(46,138,60,0.22)" stroke="rgba(95,184,68,0.35)" stroke-width="1"/>
      <ellipse cx="64" cy="48" rx="46" ry="22" fill="rgba(46,138,60,0.20)" stroke="rgba(95,184,68,0.32)" stroke-width="1"/>
      ${thermalCircles}
      <polyline points="${polyPoints}" fill="none" stroke="#ffbe3b" stroke-width="1.6" stroke-dasharray="4 3" opacity="0.85"/>
      <line x1="${lastPt[0].toFixed(1)}" y1="${lastPt[1].toFixed(1)}" x2="${rwStart[0].toFixed(1)}" y2="${rwStart[1].toFixed(1)}" stroke="#48e0ff" stroke-width="1.6" stroke-dasharray="3 3"/>
      <line x1="${rwStart[0].toFixed(1)}" y1="${rwStart[1].toFixed(1)}" x2="${rwEnd[0].toFixed(1)}" y2="${rwEnd[1].toFixed(1)}" stroke="#f4f9ff" stroke-width="4" stroke-linecap="round"/>
      ${gateDots}
      <circle cx="${px(132).toFixed(1)}" cy="${py(-66).toFixed(1)}" r="3.2" fill="#ff6238"/>
    `;
  }

  updateTitleBest(bestScore) {
    this.titleBest.textContent = String(bestScore).padStart(4, '0');
  }

  update(dt, aircraft, state, vp, viewW, viewH) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }

    const totalGates = state.gates.length;
    const cleared = state.clearedCount;
    const prefix = state.replay && state.replay.playing ? 'REPLAY \u00B7 ' : '';
    const missionLabel = state.sortie ? state.sortie.mission.name.toUpperCase() : state.route.name;
    this.courseNameEl.textContent = `${prefix}${state.route.name} \u00B7 ${missionLabel}`;
    this.gateEl.textContent = cleared >= totalGates
      ? 'LAND RWY 09'
      : `GATE ${String(cleared + 1).padStart(2, '0')}/${String(totalGates).padStart(2, '0')}`;
    this.chainEl.textContent = `x${state.chain} CHAIN`;

    const thermFpm = Math.round(aircraft.thermalLiftFpm / 10) * 10;
    this.thermalRowEl.classList.toggle('active', aircraft.inThermal);
    this.thermalValEl.textContent = thermFpm > 20 ? `+${thermFpm} FPM` : 'STANDBY';

    this.scoreEl.textContent = String(Math.round(state.score)).padStart(4, '0');
    const mins = Math.floor(state.elapsed / 60);
    const secs = Math.floor(state.elapsed % 60);
    this.timeEl.textContent = `${mins}:${String(secs).padStart(2, '0')}`;
    const windKt = state.sortie ? state.sortie.wind.kt : state.route.windKt;
    this.windEl.textContent = `${windKt}kt`;

    const spdKt = Math.round(aircraft.getAirspeedKt());
    this.spdEl.textContent = String(spdKt);
    const thrPct = Math.round(aircraft.throttle * 100);
    this.thrEl.textContent = `THR ${thrPct}%`;
    this.barThr.style.width = `${thrPct}%`;

    const fuelPct = Math.round(aircraft.fuel * 100);
    this.fuelEl.textContent = `${fuelPct}%`;
    this.barFuel.style.width = `${fuelPct}%`;
    this.barFuel.classList.toggle('low', fuelPct < 22);

    const altFt = Math.round(aircraft.getAltitudeFt());
    this.altEl.textContent = String(altFt);

    const vsRounded = Math.round(aircraft.getIndicatedVsFpm() / 10) * 10;
    const vsSign = vsRounded >= 0 ? '+' : '';
    this.vsEl.textContent = `${vsSign}${vsRounded}`;
    this.vsEl.classList.toggle('down', vsRounded < -80);

    this.flapsBtn.textContent = aircraft.flapsLabel();

    if (this.footnoteEl && state.sortie) {
      const dmgTxt = state.damage && state.damage.hits.length > 0 ? ` \u00B7 AIRFRAME ${state.damage.getOverallIntegrityPct()}%` : '';
      const repTxt = state.replay && state.replay.playing ? ` \u00B7 ${state.replay.getStatusLabel()}` : '';
      this.footnoteEl.textContent = `${state.sortie.code}/1728 \u00B7 C Cam \u00B7 F Flaps \u00B7 V Replay${dmgTxt}${repTxt}`;
    }

    this.drawHeadingTape(aircraft.getHeadingDeg());
    if (state.camMode !== 'cockpit') {
      const aiRoll = aircraft.roll + ((aircraft.instrumentBias && aircraft.instrumentBias.aiRollOffset) || 0);
      this.drawAttitudeIndicator(aiRoll, aircraft.pitch);
    }
    this.updateWaypointCue(state, vp, viewW, viewH);
  }

  drawHeadingTape(hdgDeg) {
    const ctx = this.hdgCtx;
    const w = this.hdgCanvas.width;
    const h = this.hdgCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle translucent tape backing fading out cleanly at edges
    const bgGrad = ctx.createLinearGradient(0, 0, w, 0);
    bgGrad.addColorStop(0, 'rgba(9, 30, 58, 0)');
    bgGrad.addColorStop(0.16, 'rgba(9, 30, 58, 0.56)');
    bgGrad.addColorStop(0.5, 'rgba(9, 30, 58, 0.72)');
    bgGrad.addColorStop(0.84, 'rgba(9, 30, 58, 0.56)');
    bgGrad.addColorStop(1, 'rgba(9, 30, 58, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 14, w, 52);

    const cx = w * 0.5;
    const pxPerDeg = 5.6;
    const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let offset = -75; offset <= 75; offset += 5) {
      const degRaw = Math.round((hdgDeg + offset) / 5) * 5;
      const diff = degRaw - hdgDeg;
      const x = cx + diff * pxPerDeg;
      if (x < 30 || x > w - 30) continue;

      const edgeAlpha = clamp(1 - Math.abs(x - cx) / (w * 0.48), 0, 1);
      // Keep clean breathing room behind center HDG pill
      if (Math.abs(x - cx) < 76) continue;

      const normDeg = ((degRaw % 360) + 360) % 360;
      const isMajor = normDeg % 10 === 0;

      ctx.strokeStyle = `rgba(216, 238, 255, ${(isMajor ? 0.85 : 0.42) * edgeAlpha})`;
      ctx.lineWidth = isMajor ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(x, 58);
      ctx.lineTo(x, isMajor ? 48 : 53);
      ctx.stroke();

      if (isMajor) {
        const label = cardinals[normDeg] || String(normDeg).padStart(2, '0');
        ctx.fillStyle = `rgba(244, 249, 255, ${0.92 * edgeAlpha})`;
        ctx.font = '600 22px ui-monospace, Menlo, monospace';
        ctx.fillText(label, x, 34);
      }
    }

    // Center crisp HDG readout pill
    const boxW = 148, boxH = 48;
    ctx.fillStyle = 'rgba(8, 28, 56, 0.94)';
    ctx.strokeStyle = 'rgba(126, 212, 255, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - boxW * 0.5, 16, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f4f9ff';
    ctx.font = '600 24px ui-monospace, Menlo, monospace';
    ctx.fillText(`HDG ${String(hdgDeg).padStart(3, '0')}`, cx, 41);
  }

  drawAttitudeIndicator(roll, pitch) {
    const ctx = this.attCtx;
    const w = this.attCanvas.width;
    const h = this.attCanvas.height;
    const cx = w * 0.5, cy = h * 0.5, r = w * 0.47;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    const pitchPx = clamp(pitch / DEG, -35, 35) * 3.1;

    // Sky hemisphere
    const skyG = ctx.createLinearGradient(0, -r, 0, pitchPx);
    skyG.addColorStop(0, '#0c5cb8');
    skyG.addColorStop(1, '#2ca3eb');
    ctx.fillStyle = skyG;
    ctx.fillRect(-r * 1.6, -r * 1.8 + pitchPx, r * 3.2, r * 1.8);

    // Earth hemisphere
    const earthG = ctx.createLinearGradient(0, pitchPx, 0, r * 1.4);
    earthG.addColorStop(0, '#96683f');
    earthG.addColorStop(1, '#58391e');
    ctx.fillStyle = earthG;
    ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.8);

    // Horizon line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, pitchPx);
    ctx.lineTo(r * 1.5, pitchPx);
    ctx.stroke();

    // Pitch ladder rungs
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.4;
    for (let deg = -20; deg <= 20; deg += 10) {
      if (deg === 0) continue;
      const py = pitchPx - deg * 3.1;
      const hw = deg % 20 === 0 ? 44 : 26;
      ctx.beginPath();
      ctx.moveTo(-hw, py);
      ctx.lineTo(hw, py);
      ctx.stroke();
    }
    ctx.restore();

    // Top roll scale ticks
    ctx.strokeStyle = 'rgba(235, 246, 255, 0.82)';
    ctx.lineWidth = 2.4;
    for (const deg of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
      const a = (-90 + deg) * DEG;
      const r0 = deg % 30 === 0 ? r - 14 : r - 9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.stroke();
    }

    // Cyan moving bank index triangle
    const rollA = (-90 - clamp(roll / DEG, -50, 50)) * DEG;
    ctx.fillStyle = '#48e0ff';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(rollA) * (r - 18), cy + Math.sin(rollA) * (r - 18), 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Fixed yellow-orange miniature aircraft silhouette in center
    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy);
    ctx.lineTo(cx - 18, cy);
    ctx.lineTo(cx - 18, cy + 12);
    ctx.moveTo(cx + 56, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.lineTo(cx + 18, cy + 12);
    ctx.stroke();
    ctx.fillStyle = '#ff6238';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  updateWaypointCue(state, vp, viewW, viewH) {
    const target = state.activeGateIdx < state.gates.length
      ? state.gates[state.activeGateIdx].pos
      : RUNWAY.start;
    const label = state.activeGateIdx < state.gates.length
      ? `GATE ${state.activeGateIdx + 1}`
      : 'RWY 09';

    const proj = projectToScreen(target, vp, viewW, viewH);
    const margin = 86;
    if (proj.visible && proj.x > margin && proj.x < viewW - margin && proj.y > margin && proj.y < viewH - margin) {
      this.waypointCue.style.display = 'none';
      return;
    }

    let sx = proj.x;
    let sy = proj.y;
    if (proj.behind) {
      sx = viewW - sx;
      sy = viewH - margin;
    }
    sx = clamp(sx, margin, viewW - margin);
    sy = clamp(sy, margin, viewH - margin);
    this.waypointCue.style.display = 'inline-flex';
    this.waypointCue.style.left = `${sx}px`;
    this.waypointCue.style.top = `${sy}px`;
    this.waypointCue.textContent = label;
  }

  showDebrief(summary) {
    const s = summary.sortie;
    const lg = summary.landingGrade;
    document.getElementById('debrief-route').textContent =
      `SORTIE #${String(s.number).padStart(4, '0')} / ${s.total} \u00B7 ${s.course.label.toUpperCase()} \u00B7 ${s.mission.name.toUpperCase()}`;
    document.getElementById('debrief-heading').textContent = summary.heading;
    document.getElementById('debrief-tier-badge').textContent = lg.tier;
    document.getElementById('debrief-grade').textContent = summary.grade;
    document.getElementById('debrief-landing-note').textContent = `${lg.label} \u00B7 +${lg.totalLandingBonus} PTS`;

    document.getElementById('lm-sink').textContent = `${lg.sinkFpm} FPM`;
    document.getElementById('lm-center').textContent = `${lg.centerOffsetM} m`;
    document.getElementById('lm-zone').textContent = `${lg.alongM} m`;
    document.getElementById('lm-bank').textContent = `${lg.rollDeg}\u00B0 \u00B7 ${lg.speedKt} KT`;

    document.getElementById('debrief-mission-obj').textContent = summary.missionEval.progress;
    const m = Math.floor(summary.timeSec / 60);
    const sec = Math.floor(summary.timeSec % 60);
    document.getElementById('debrief-time').textContent = `${m}:${String(sec).padStart(2, '0')} \u00B7 x${summary.maxChain}`;
    document.getElementById('debrief-integrity').textContent = `${summary.integrityPct}% (${summary.damageHits} HITS)`;
    document.getElementById('debrief-fuel').textContent = `${summary.activeFaults.length} FLT \u00B7 ${summary.fuelPct}%`;

    const faultNote = summary.activeFaults.length > 0
      ? `Field faults: ${summary.activeFaults.map((f) => `${f.id} ${f.name}`).join(', ')}`
      : 'Airframe faults: None (clean rig)';
    document.getElementById('debrief-fault-note').textContent = faultNote;
    document.getElementById('debrief-score').textContent = String(summary.finalScore);

    const replayBtn = document.getElementById('btn-replay');
    replayBtn.disabled = !summary.canReplay;
    replayBtn.textContent = summary.canReplay ? `Watch replay (${summary.replayFrames}f)` : 'No replay';

    for (let i = 1; i <= 3; i++) {
      document.getElementById(`star-${i}`).classList.toggle('lit', i <= summary.stars);
    }
  }
}
