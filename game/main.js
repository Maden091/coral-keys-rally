// Golden-Hour v2 Coral Keys Rally Main Loop.
// Orchestrates 12 mission kinds, 1,728 sorties, per-hit damage, 42 faults/borrowed parts,
// 20 Hz input replay, holographic ghost rival fleet, dramatic close-up chase camera,
// cockpit VHF radio chatter feed, and detailed 6-axis landing grading.

import {
  MISSION_KINDS,
  TOTAL_SORTIES,
  createMissionTracker,
  decodeSortie,
  encodeSortie,
  evaluateLanding,
} from './missions/12-mission-kinds.js';
import { DamageModel } from './damage/every-hit.js';
import { FAULTS_42, combineFaultModifiers, rollFaultsForSortie } from './faults/42-faults.js';
import { FlightReplay } from './replay/replay.js';
import { Aircraft, GhostRivalFleet } from './aircraft.js';
import { FlightAudio } from './audio.js';
import { CockpitView } from './cockpit.js';
import { HudController } from './hud.js';
import {
  DEG,
  clamp,
  m4LookAt,
  m4Mul,
  m4Perspective,
  v3Add,
  v3Dist,
  v3Dot,
  v3Lerp,
  v3Scale,
  v3Sub,
} from './math.js';
import { Renderer } from './renderer.js';
import { ROUTES, RUNWAY, createWorld } from './world.js';

const glCanvas = document.getElementById('gl-canvas');
const cockpitCanvas = document.getElementById('cockpit-canvas');

const renderer = new Renderer(glCanvas);
const world = createWorld(renderer);
const aircraft = new Aircraft(renderer);
const ghostFleet = new GhostRivalFleet(aircraft.airframeMesh);
const cockpit = new CockpitView(cockpitCanvas);
const hud = new HudController();
const audio = new FlightAudio();
const damage = new DamageModel();
const replay = new FlightReplay();

const STORAGE_KEY = 'coral_keys_rally_best_v2';

// Mission-specific VHF 122.8 MHz radio chatter feed shown live inside cockpit avionics!
const MISSION_RADIO_INTRO = {
  'gate-rally': ['CKR TOWER', 'Ghost rivals ahead Gate 03. Hold x3 chain!'],
  'thermal-hunt': ['SOAR CONTROL', 'Warm sunset thermals active off lighthouse.'],
  'mail-drop': ['HARBOR POST', 'Descend below 160 ft over piers for drops.'],
  'doctor-ferry': ['MEDEVAC-2', 'Keep bank gentle, doctor onboard for RWY 09.'],
  'survey-rings': ['REEF SURVEY', 'Hit gate bullseyes to log coral telemetry.'],
  'photo-pass': ['RECON OPS', 'Wings level past lighthouse & village ridge.'],
  'rescue-pickup': ['COAST SAR', 'Deploy flaps, slow pass under 95 kt over yacht.'],
  'cargo-balance': ['FREIGHT OPS', 'Aft CG heavy crates — smooth control inputs.'],
  'storm-run': ['WEATHER ADV', 'Squall gusts active! Watch wing shear & crab.'],
  'night-lamps': ['TWILIGHT ATC', 'Follow golden beacons to lit RWY 09 lamps.'],
  'formation-follow': ['LEAD WING', 'Hold echelon on cyan ghost lead through bay!'],
  'landing-precision': ['CKR TOWER', 'Cleared RWY 09 — plant mains on touchdown bars.'],
};

const state = {
  mode: 'title',
  camMode: 'chase',
  sortieNumber: 1,
  sortie: decodeSortie(1),
  activeFaults: rollFaultsForSortie(1, 0),
  missionTracker: null,
  damage,
  replay,
  ghostFleet,
  radio: { speaker: 'CKR TOWER', text: 'Ghost rivals ahead Gate 03. Hold x3 chain!' },
  routeId: 'rally',
  route: ROUTES.rally,
  gates: [],
  activeGateIdx: 0,
  clearedCount: 0,
  chain: 1,
  maxChain: 1,
  score: 0,
  elapsed: 0,
  bestScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
  thermalScoreAccum: 0,
  lastGateClearTime: 0,
  lastGrazeTime: -5,
  time: 0,
  debriefOrbitAngle: 0,
  lastLandingGrade: null,
};

const cam = {
  pos: [-90, 52, 130],
  target: [-50, 44, 70],
  up: [0, 1, 0],
};

const keys = new Set();
const mouse = { dragging: false, pitch: 0, roll: 0 };

function setRadio(speaker, text) {
  state.radio = { speaker, text };
}

function applySortie(num) {
  const s = decodeSortie(num);
  state.sortieNumber = s.number;
  state.sortie = s;
  state.routeId = s.course.routeId;
  state.route = ROUTES[state.routeId] || ROUTES.rally;
  state.activeFaults = rollFaultsForSortie(s.number, s.windIdx);
  state.gates = world.buildGateList(state.routeId);
  if (s.course.gateOffsetY) {
    state.gates.forEach((g) => { g.pos[1] += s.course.gateOffsetY; });
  }
  ghostFleet.seed(state.gates, 1.85, 2.75);
  renderer.setSkyMood(s.mission.skyMood);
  const intro = MISSION_RADIO_INTRO[s.mission.id] || ['CKR TOWER', 'Cleared for Coral Keys rally departure.'];
  setRadio(intro[0], intro[1]);
  hud.renderSortieMenu(s, state.activeFaults, MISSION_KINDS, TOTAL_SORTIES, FAULTS_42.length);
  hud.renderRouteChart(state.routeId);
}

function selectMissionKind(missionId) {
  const idx = MISSION_KINDS.findIndex((m) => m.id === missionId);
  if (idx < 0) return;
  const s = state.sortie;
  applySortie(encodeSortie(s.courseIdx, idx, s.windIdx, s.airframeIdx));
}

function selectCourseIndex(courseIdx) {
  const s = state.sortie;
  applySortie(encodeSortie(courseIdx, s.missionIdx, s.windIdx, s.airframeIdx));
}

function cycleSortie(delta) {
  applySortie(state.sortieNumber + delta);
}

function randomSortie() {
  applySortie(1 + Math.floor(Math.random() * TOTAL_SORTIES));
}

function startRally(initialCam = 'chase') {
  audio.unlock();
  replay.stopPlayback();
  damage.reset();
  state.mode = 'playing';
  state.camMode = initialCam;
  state.gates = world.buildGateList(state.routeId);
  if (state.sortie.course.gateOffsetY) {
    state.gates.forEach((g) => { g.pos[1] += state.sortie.course.gateOffsetY; });
  }
  ghostFleet.seed(state.gates, 1.85, 2.75);
  state.missionTracker = createMissionTracker(state.sortie);
  state.activeGateIdx = 0;
  state.clearedCount = 0;
  state.chain = 1;
  state.maxChain = 1;
  state.score = 0;
  state.elapsed = 0;
  state.thermalScoreAccum = 0;
  state.lastGateClearTime = 0;
  state.lastGrazeTime = -5;
  state.lastLandingGrade = null;

  aircraft.reset(state.route);
  aircraft.seedBankingContrail();
  renderer.setSkyMood(state.sortie.mission.skyMood);
  const intro = MISSION_RADIO_INTRO[state.sortie.mission.id] || ['CKR TOWER', 'Cleared for sunset rally.'];
  setRadio(intro[0], intro[1]);
  replay.startRecording({
    sortieCode: state.sortie.code,
    missionName: state.sortie.mission.name,
  });

  snapDramaticChaseCamera();
  hud.setCameraMode(state.camMode);
  hud.setMode('playing');
  const faultTag = state.activeFaults.length ? state.activeFaults[0].id : 'CLEAN AIRFRAME';
  hud.showToast(`${state.sortie.code} \u00B7 ${state.sortie.mission.name.toUpperCase()}`, faultTag, 2.2);
}

function toggleCamera() {
  state.camMode = state.camMode === 'chase' ? 'cockpit' : 'chase';
  hud.setCameraMode(state.camMode);
  if (state.camMode === 'chase') cockpit.clear();
}

function startReplayPlayback() {
  if (!replay.canPlay()) return;
  audio.unlock();
  state.mode = 'playing';
  replay.startPlayback();
  setRadio('REPLAY', 'Playing recorded sortie inputs & telemetry.');
  hud.setCameraMode(state.camMode);
  hud.setMode('playing');
  hud.showToast('REPLAY PLAYBACK', 'PRESS V OR ESC TO EXIT', 2.4);
}

function triggerDebrief(manualSummary = null) {
  replay.stopRecording();
  replay.stopPlayback();
  state.mode = 'debrief';
  state.debriefOrbitAngle = 0.65;
  cockpit.clear();
  hud.setMode('debrief');

  const gatesTotal = state.gates.length;
  const gatesCleared = manualSummary ? manualSummary.gatesCleared : state.clearedCount;
  const fuelPct = Math.round(aircraft.fuel * 100);
  const elapsedSec = manualSummary ? manualSummary.timeSec : state.elapsed;
  const maxChain = manualSummary ? manualSummary.maxChain : state.maxChain;

  const landingGrade = manualSummary && manualSummary.landingGrade
    ? manualSummary.landingGrade
    : evaluateLanding({
        sinkFpm: manualSummary ? manualSummary.touchdownFpm : aircraft.touchdownFpm,
        centerOffsetM: manualSummary ? (manualSummary.centerOffsetM ?? 1.2) : aircraft.touchdownCenterM,
        alongM: manualSummary ? (manualSummary.alongM ?? 44) : aircraft.touchdownAlongM,
        rollDeg: manualSummary ? (manualSummary.rollDeg ?? 2) : aircraft.touchdownRollDeg,
        speedKt: manualSummary ? (manualSummary.speedKt ?? 68) : aircraft.touchdownSpeedKt,
        flapsIndex: manualSummary ? (manualSummary.flapsIndex ?? 2) : aircraft.touchdownFlapsIndex,
      });
  state.lastLandingGrade = landingGrade;

  const missionEval = state.missionTracker
    ? state.missionTracker.evaluate({
        clearedCount: gatesCleared,
        gatesTotal,
        maxChain,
        damageHits: damage.hits.length,
        landingGrade,
      })
    : { progress: `${gatesCleared}/${gatesTotal} GATES`, complete: gatesCleared >= gatesTotal, bonus: 500 };

  const integrityPct = damage.getOverallIntegrityPct();
  const timeBonus = Math.max(0, Math.round((state.sortie.mission.parSec + 36 - elapsedSec) * 9));
  const faultBonus = state.activeFaults.length * 160;
  const finalScore = manualSummary && manualSummary.finalScore
    ? manualSummary.finalScore
    : Math.round(state.score + landingGrade.totalLandingBonus + missionEval.bonus + timeBonus + fuelPct * 3 + faultBonus);

  if (finalScore > state.bestScore) {
    state.bestScore = finalScore;
    try { localStorage.setItem(STORAGE_KEY, String(finalScore)); } catch {}
    hud.updateTitleBest(state.bestScore);
  }

  let stars = 1;
  if (gatesCleared >= Math.min(7, gatesTotal) && finalScore >= 2800) stars = 2;
  if (gatesCleared >= gatesTotal && finalScore >= 4200 && (landingGrade.tier === 'S' || landingGrade.tier === 'A')) stars = 3;
  if (manualSummary && manualSummary.stars) stars = manualSummary.stars;

  const gradeTitle = stars === 3 ? 'GOLD RALLY ACE' : stars === 2 ? 'SILVER NAVIGATOR' : 'ISLAND QUALIFIER';

  hud.showDebrief({
    sortie: state.sortie,
    missionEval,
    landingGrade,
    integrityPct,
    damageSummary: damage.summaryText(),
    damageHits: damage.hits.length,
    activeFaults: state.activeFaults,
    canReplay: replay.canPlay(),
    replayFrames: replay.frames.length,
    heading: `Runway 09 \u00B7 Grade ${landingGrade.tier}`,
    grade: gradeTitle,
    gatesCleared,
    gatesTotal,
    timeSec: elapsedSec,
    maxChain,
    fuelPct,
    finalScore,
    stars,
  });
}

// Wire UI Buttons
document.getElementById('btn-fly').addEventListener('click', () => startRally('chase'));
document.getElementById('btn-fly-cockpit').addEventListener('click', () => startRally('cockpit'));
document.getElementById('btn-sortie-prev').addEventListener('click', () => cycleSortie(-1));
document.getElementById('btn-sortie-next').addEventListener('click', () => cycleSortie(1));
document.getElementById('btn-sortie-rand').addEventListener('click', randomSortie);
document.getElementById('btn-retry').addEventListener('click', () => startRally(state.camMode));
document.getElementById('btn-replay').addEventListener('click', startReplayPlayback);
document.getElementById('btn-menu').addEventListener('click', () => {
  replay.stopPlayback();
  state.mode = 'title';
  cockpit.clear();
  hud.setMode('title');
});
document.getElementById('btn-flaps').addEventListener('click', () => {
  const lbl = aircraft.cycleFlaps();
  setRadio('COPILOT', `${lbl} selected — check airspeed.`);
  hud.showToast(lbl, '', 1.1);
});
document.getElementById('btn-cam').addEventListener('click', toggleCamera);

document.getElementById('mission-grid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mission]');
  if (btn) selectMissionKind(btn.dataset.mission);
});
document.getElementById('course-pills').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-course-idx]');
  if (btn) selectCourseIndex(Number(btn.dataset.courseIdx));
});

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
  keys.add(code);

  if (state.mode === 'title' && (code === 'Enter' || code === 'Space')) { startRally('chase'); return; }
  if (state.mode === 'debrief') {
    if (code === 'KeyV' && replay.canPlay()) { startReplayPlayback(); return; }
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') { startRally(state.camMode); return; }
  }
  if (state.mode !== 'playing') return;

  if (code === 'KeyC') toggleCamera();
  else if (code === 'KeyF') {
    const lbl = aircraft.cycleFlaps();
    setRadio('COPILOT', `${lbl} deployed for approach.`);
    hud.showToast(lbl, '', 1.1);
  } else if (code === 'KeyV') {
    if (replay.playing) { replay.stopPlayback(); triggerDebrief(); }
    else if (replay.canPlay()) startReplayPlayback();
  } else if (code === 'KeyR') startRally(state.camMode);
  else if (code === 'KeyM') {
    const muted = audio.toggleMute();
    hud.showToast(muted ? 'AUDIO MUTED' : 'AUDIO ACTIVE', '', 1.0);
  } else if (code === 'Escape') {
    replay.stopPlayback();
    state.mode = 'title';
    cockpit.clear();
    hud.setMode('title');
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

glCanvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing' || replay.playing) return;
  audio.unlock();
  mouse.dragging = true;
  updateMouseStick(e);
});
window.addEventListener('pointermove', (e) => {
  if (!mouse.dragging || state.mode !== 'playing') return;
  updateMouseStick(e);
});
window.addEventListener('pointerup', () => { mouse.dragging = false; mouse.pitch = 0; mouse.roll = 0; });
window.addEventListener('wheel', (e) => {
  if (state.mode !== 'playing' || replay.playing) return;
  aircraft.throttle = clamp(aircraft.throttle - Math.sign(e.deltaY) * 0.05, 0, 1);
}, { passive: true });

function updateMouseStick(e) {
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = (e.clientY / window.innerHeight) * 2 - 1;
  mouse.roll = clamp(nx * 1.4, -1, 1);
  mouse.pitch = clamp(-ny * 1.4, -1, 1);
}

function readControls() {
  let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
  if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) pitch -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('KeyE')) yaw += 1;
  if (keys.has('KeyQ')) yaw -= 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;
  if (mouse.dragging) {
    pitch = clamp(pitch + mouse.pitch, -1, 1);
    roll = clamp(roll + mouse.roll, -1, 1);
  }
  return { pitch, roll, yaw, throttleDelta };
}

function checkGatePass() {
  if (state.activeGateIdx >= state.gates.length) return;
  const g = state.gates[state.activeGateIdx];
  const d = v3Dist(aircraft.pos, g.pos);
  const offset = v3Sub(aircraft.pos, g.pos);
  const along = Math.abs(v3Dot(offset, g.forward));

  if (along < 4.5 && d >= g.radius - 1.6 && d <= g.radius + 3.4 && state.elapsed - state.lastGrazeTime > 1.8) {
    state.lastGrazeTime = state.elapsed;
    const side = v3Dot(offset, g.right) >= 0 ? 1 : -1;
    const hitZone = Math.abs(v3Dot(offset, g.up)) > 11 ? 'tail' : 'wing';
    const rec = damage.applyHit(hitZone, 0.16, `Gate ${g.index + 1} rim graze`, state.elapsed, side);
    if (rec) {
      setRadio('AIRFRAME', `${rec.zone.toUpperCase()} grazed ring — trim compensating!`);
      hud.showToast(`${rec.zone.toUpperCase()} RIM GRAZE`, `INTEGRITY ${damage.getOverallIntegrityPct()}%`, 1.8);
    }
  }

  if (d < g.radius + 5.5 && along < 11.5) {
    g.cleared = true;
    g.clearedTime = state.time;
    state.clearedCount++;
    state.activeGateIdx++;

    if (state.clearedCount === 1 || state.elapsed - state.lastGateClearTime < 14) {
      state.chain = Math.min(3, state.chain + (state.clearedCount > 1 ? 1 : 0));
    } else {
      state.chain = 1;
    }
    state.maxChain = Math.max(state.maxChain, state.chain);
    state.lastGateClearTime = state.elapsed;

    const bullseye = d < 6.5;
    if (bullseye && state.missionTracker) state.missionTracker.bullseyes++;
    const pts = (bullseye ? 260 : 180) * state.chain;
    state.score += pts;
    audio.playGateChime(state.chain);

    if (state.activeGateIdx >= state.gates.length) {
      setRadio('CKR TOWER', 'All 9 gates clear! Final approach RWY 09.');
      hud.showToast('ALL 9 GATES CLEARED \u00B7 LAND ON RWY 09', `+${pts}`, 3.0);
    } else {
      setRadio('CKR TOWER', `Gate ${String(state.clearedCount).padStart(2, '0')} clean! Ghost rival ahead.`);
      const tag = bullseye ? `BULLSEYE GATE ${String(state.clearedCount).padStart(2, '0')}` : `GATE ${String(state.clearedCount).padStart(2, '0')} CLEARED`;
      hud.showToast(tag, `+${pts} (x${state.chain})`, 1.8);
    }
  }
}

// Dramatic Golden-Hour Close-Up Chase Camera (larger banking plane framing the sunset vista!)
function computeChaseCameraPose() {
  const flatRight = [Math.cos(aircraft.yaw), 0, Math.sin(aircraft.yaw)];
  const sideBias = clamp(aircraft.roll * 1.4, -1, 1);
  // Sit close aft and slightly off-axis so the sweeping red wing & helmeted canopy dominate left-foreground
  const offsetBack = v3Scale(aircraft.forward, -8.8);
  const offsetSide = v3Scale(flatRight, 2.8 - sideBias * 2.2);
  const desiredPos = v3Add(v3Add(aircraft.pos, offsetBack), v3Add(offsetSide, [0, 2.3, 0]));
  const desiredTarget = v3Add(
    v3Add(aircraft.pos, v3Scale(aircraft.forward, 24)),
    v3Add(v3Scale(flatRight, 4.4), [0, -0.4, 0]),
  );
  return { desiredPos, desiredTarget };
}

function snapDramaticChaseCamera() {
  const { desiredPos, desiredTarget } = computeChaseCameraPose();
  cam.pos = desiredPos;
  cam.target = desiredTarget;
  cam.up = [0, 1, 0];
}

function updateTitleDemo(dt) {
  const a = state.time * 0.22;
  const cx = 42, cz = -48, rx = 132, rz = 112;
  aircraft.pos = [cx + Math.cos(a) * rx, 48 + Math.sin(a * 2) * 7, cz + Math.sin(a) * rz];
  aircraft.yaw = Math.atan2(-Math.sin(a) * rx, -(Math.cos(a) * rz));
  aircraft.pitch = Math.cos(a * 2) * 0.06;
  aircraft.roll = -0.45;
  aircraft.throttle = 0.74;
  aircraft.propAngle += dt * 44;
  aircraft.updateBasis();

  // Golden-hour unobstructed vista over turquoise harbor facing low setting sun, golden gates, lighthouse & Runway 09
  cam.pos = [-96 + Math.sin(state.time * 0.10) * 10, 68 + Math.cos(state.time * 0.14) * 4, 96];
  cam.target = [110, 26, -82];
  cam.up = [0, 1, 0];
}

function updateDebriefCamera(dt) {
  state.debriefOrbitAngle += dt * 0.15;
  const r = 24;
  cam.pos = [
    aircraft.pos[0] + Math.cos(state.debriefOrbitAngle) * r,
    aircraft.pos[1] + 9.0,
    aircraft.pos[2] + Math.sin(state.debriefOrbitAngle) * r,
  ];
  cam.target = [aircraft.pos[0], aircraft.pos[1] + 2.0, aircraft.pos[2]];
  cam.up = [0, 1, 0];
}

function updateFlightCamera(dt) {
  if (state.camMode === 'cockpit') {
    const eye = v3Add(v3Add(aircraft.pos, v3Scale(aircraft.up, 0.96)), v3Scale(aircraft.forward, -0.45));
    cam.pos = eye;
    cam.target = v3Add(eye, v3Scale(aircraft.forward, 80));
    cam.up = aircraft.up;
    return;
  }
  const { desiredPos, desiredTarget } = computeChaseCameraPose();
  cam.pos = v3Lerp(cam.pos, desiredPos, 1 - Math.exp(-8.5 * dt));
  cam.target = v3Lerp(cam.target, desiredTarget, 1 - Math.exp(-10.5 * dt));
  cam.up = [0, 1, 0];
}

function renderFrame(dt) {
  renderer.resize();
  cockpit.resize();

  const aspect = renderer.width / renderer.height;
  const fov = (state.camMode === 'cockpit' ? 60 : 54) * DEG;
  const proj = m4Perspective(fov, aspect, 0.5, 3600);
  const view = m4LookAt(cam.pos, cam.target, cam.up);
  const vp = m4Mul(proj, view);

  renderer.beginFrame(view, proj, cam.pos, state.time, aircraft.pos);
  world.render(renderer, state.time, state.gates, state.activeGateIdx, state.route.thermals);

  // Ghost rival planes racing the golden gate chain with glowing cyan slipstream ribbons
  ghostFleet.updateAndRender(renderer, state.gates, state.mode === 'debrief' ? 0 : dt, state.time);

  // Mission target beacons (Formation Follow / Mail Drop / Photo Pass / SAR)
  if (state.mode === 'playing' && state.missionTracker) {
    if (state.sortie.mission.id === 'formation-follow') {
      renderer.pushParticle(state.missionTracker.leadPos, 0.35, 0.96, 1.0, 0.95, 5.2);
    }
    for (const z of state.missionTracker.zones) {
      if (!z.done) {
        renderer.pushParticle([z.pos[0], z.pos[1] + Math.sin(state.time * 3) * 3, z.pos[2]], 1.0, 0.56, 0.22, 0.92, 4.4);
      }
    }
  }

  if (state.mode !== 'playing' || state.camMode !== 'cockpit') {
    aircraft.render(renderer);
  }

  // Flush sweeping white contrail & cyan ghost ribbons, then additive glow particles
  renderer.flushRibbons();
  renderer.flushParticles();

  if (state.mode === 'playing') {
    if (state.camMode === 'cockpit') cockpit.render(aircraft, state.time, state);
    else cockpit.clear();
    hud.update(dt, aircraft, state, vp, window.innerWidth, window.innerHeight);
  } else {
    cockpit.clear();
  }
}

let lastNow = performance.now();
function loop(now) {
  const dt = Math.min((now - lastNow) / 1000, 0.05);
  lastNow = now;
  state.time += dt;

  if (state.mode === 'title') {
    updateTitleDemo(dt);
    audio.update(aircraft, false);
  } else if (state.mode === 'playing') {
    if (replay.playing) {
      replay.stepPlayback(dt, aircraft, state);
      updateFlightCamera(dt);
      audio.update(aircraft, true);
    } else {
      state.elapsed += dt;
      const controls = readControls();
      const faultMods = combineFaultModifiers(state.activeFaults, state.elapsed);
      const damageEffects = damage.getHandlingEffects(state.elapsed);
      const gustAmp = state.sortie.wind.gust + (state.sortie.mission.gustStrength || 0) * 1.4;
      const gustVec = gustAmp > 0.25
        ? [
            Math.sin(state.time * 1.9) * gustAmp * 2.2,
            Math.cos(state.time * 2.7) * gustAmp * 1.3,
            Math.cos(state.time * 1.6) * gustAmp * 2.2,
          ]
        : [0, 0, 0];

      const allowLanding = state.routeId === 'free'
        || state.sortie.mission.id === 'landing-precision'
        || state.clearedCount >= state.gates.length;

      const res = aircraft.update(dt, controls, state.route, allowLanding, {
        airframe: state.sortie.airframe,
        windVec: state.sortie.wind.vec,
        gustVec,
        damageEffects,
        faultMods,
        cargoLoad: state.sortie.mission.cargoLoad || null,
      });

      replay.recordTick(dt, state.elapsed, controls, aircraft, state);

      if (aircraft.stallWarning) {
        setRadio('WARN STALL', 'Airspeed low! Nose down & add throttle.');
      } else if (aircraft.gearWarning) {
        setRadio('GEAR CHECK', 'Approach RWY 09 — deploy flaps & slow down.');
      }

      if (aircraft.inThermal) {
        state.thermalScoreAccum += dt * 45;
        if (state.thermalScoreAccum >= 10) {
          const bonus = Math.floor(state.thermalScoreAccum);
          state.score += bonus;
          state.thermalScoreAccum -= bonus;
        }
      }

      checkGatePass();

      if (state.missionTracker) {
        const activeGate = state.gates[state.activeGateIdx] || null;
        const mEvt = state.missionTracker.update(dt, aircraft, state.time, activeGate);
        if (mEvt) {
          state.score += 250;
          audio.playGateChime(3);
          setRadio('MISSION OPS', `${mEvt} logged! +250 bonus.`);
          hud.showToast(mEvt, '+250', 2.0);
        }
      }

      if (res.event === 'landed') {
        if (res.hardGear) damage.applyHit('gear', 0.22, 'Hard runway touchdown', state.elapsed);
        audio.playTouchdown();
        setRadio('CKR TOWER', 'Touchdown RWY 09! Welcome back, Coral-1.');
        setTimeout(() => {
          if (state.mode === 'playing' && aircraft.landed) triggerDebrief();
        }, 900);
      } else if (res.event === 'skim') {
        const rec = damage.applyHit(res.hitZone || 'wing', 0.14, 'Low-altitude surface skim', state.elapsed);
        setRadio('AIRFRAME', `${(rec ? rec.zone : 'WING').toUpperCase()} skim impact — pull up!`);
        hud.showToast(rec ? `${rec.zone.toUpperCase()} SKIM HIT` : 'LOW PULL-UP', `AIRFRAME ${damage.getOverallIntegrityPct()}%`, 1.4);
      } else if (res.event === 'gear-bump') {
        damage.applyHit('gear', 0.12, 'High-speed runway bounce', state.elapsed);
      }

      updateFlightCamera(dt);
      audio.update(aircraft, true);
    }
  } else if (state.mode === 'debrief') {
    aircraft.update(dt, { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0 }, state.route, true);
    updateDebriefCamera(dt);
    audio.update(aircraft, false);
  }

  renderFrame(dt);
  requestAnimationFrame(loop);
}

// Initialize on Golden-Hour Sortie #0001
applySortie(1);
hud.updateTitleBest(state.bestScore);
hud.setMode('title');
requestAnimationFrame(loop);

// Runtime verification interface for live headless testing
window.__CORAL_KEYS__ = {
  state,
  aircraft,
  cam,
  damage,
  replay,
  ghostFleet,
  MISSION_KINDS,
  FAULTS_42,
  TOTAL_SORTIES,
  applySortie,
  selectMissionKind,
  startRally,
  toggleCamera,
  startReplayPlayback,
  setRadio,
  triggerDebrief,
  stepRender(customPose = null) {
    if (customPose) {
      if (customPose.pos) aircraft.pos = [...customPose.pos];
      if (customPose.yaw !== undefined) aircraft.yaw = customPose.yaw;
      if (customPose.pitch !== undefined) aircraft.pitch = customPose.pitch;
      if (customPose.roll !== undefined) aircraft.roll = customPose.roll;
      if (customPose.speedMs !== undefined) aircraft.speedMs = customPose.speedMs;
      if (customPose.throttle !== undefined) aircraft.throttle = customPose.throttle;
      if (customPose.fuel !== undefined) aircraft.fuel = customPose.fuel;
      if (customPose.vsFpm !== undefined) aircraft.vsFpm = customPose.vsFpm;
      if (customPose.stallWarning !== undefined) aircraft.stallWarning = customPose.stallWarning;
      if (customPose.gearWarning !== undefined) aircraft.gearWarning = customPose.gearWarning;
      if (customPose.thermalLiftFpm !== undefined) {
        aircraft.thermalLiftFpm = customPose.thermalLiftFpm;
        aircraft.inThermal = customPose.thermalLiftFpm > 100;
      }
      if (customPose.rollInput !== undefined) aircraft.rollInput = customPose.rollInput;
      if (customPose.pitchInput !== undefined) aircraft.pitchInput = customPose.pitchInput;
      if (customPose.score !== undefined) state.score = customPose.score;
      if (customPose.elapsed !== undefined) state.elapsed = customPose.elapsed;
      if (customPose.chain !== undefined) state.chain = customPose.chain;
      if (customPose.clearedCount !== undefined) {
        state.clearedCount = customPose.clearedCount;
        state.activeGateIdx = customPose.clearedCount;
        state.gates.forEach((g, idx) => { g.cleared = idx < customPose.clearedCount; });
      }
      if (customPose.radio) setRadio(customPose.radio[0], customPose.radio[1]);
      aircraft.updateBasis();
      if (customPose.seedContrail) aircraft.seedBankingContrail();
      if (customPose.ghostSeed) ghostFleet.seed(state.gates, customPose.ghostSeed[0], customPose.ghostSeed[1]);
      if (customPose.camPos && customPose.camTarget) {
        cam.pos = [...customPose.camPos];
        cam.target = [...customPose.camTarget];
        cam.up = customPose.camUp ? [...customPose.camUp] : [0, 1, 0];
      } else if (state.camMode === 'cockpit') {
        updateFlightCamera(0.016);
      } else {
        snapDramaticChaseCamera();
      }
    }
    renderFrame(0.016);
  },
};
