// Twelve distinct tropical air-rally mission kinds and deterministic 1,728-sortie generator.
// Sortie space: 4 courses x 12 mission kinds x 6 wind states x 6 airframe setups = 1,728 sorties.

import { clamp, v3Dist } from '../math.js';

export const MISSION_KINDS = [
  {
    id: 'gate-rally',
    index: 1,
    name: 'Gate Rally',
    tag: 'SPEED CHAIN',
    summary: 'Thread all 9 golden harbor gates in sequence to hold a x3 chain, then stick RWY 09.',
    goalLabel: 'Clear 9/9 gates & land RWY 09',
    parSec: 68,
    baseBonus: 500,
    skyMood: 'midday',
    requireGates: 9,
    evalObjective(ctx) {
      return {
        progress: `${String(ctx.clearedCount).padStart(2, '0')}/${String(ctx.gatesTotal).padStart(2, '0')} GATES`,
        complete: ctx.clearedCount >= ctx.gatesTotal,
        bonus: ctx.clearedCount >= ctx.gatesTotal ? 500 + ctx.maxChain * 120 : 0,
      };
    },
  },
  {
    id: 'thermal-hunt',
    index: 2,
    name: 'Thermal Hunt',
    tag: 'UPDRAFT SOAR',
    summary: 'Ride midday coastal thermals to harvest 600 ft of updraft climb while clearing gates.',
    goalLabel: 'Gain 600 ft in coastal thermals',
    parSec: 78,
    baseBonus: 650,
    skyMood: 'midday',
    thermalTargetFt: 600,
    evalObjective(ctx) {
      const gained = Math.round(ctx.thermalClimbFt);
      return {
        progress: `THERMAL ${Math.min(gained, 600)}/600 FT`,
        complete: gained >= 600,
        bonus: gained >= 600 ? 650 : Math.round(gained * 0.7),
      };
    },
  },
  {
    id: 'mail-drop',
    index: 3,
    name: 'Mail Drop',
    tag: 'LOW PASS',
    summary: 'Make low-altitude mail drops below 160 ft over the harbor docks, village, and lighthouse.',
    goalLabel: 'Drop 3 mail sacks under 160 ft',
    parSec: 72,
    baseBonus: 700,
    skyMood: 'midday',
    dropZones: [
      { label: 'Harbor Pier', pos: [108, 22, -32], radius: 44, maxAltFt: 165 },
      { label: 'Lighthouse Cove', pos: [132, 28, -66], radius: 46, maxAltFt: 175 },
      { label: 'West Lagoon Pier', pos: [-130, 22, -96], radius: 46, maxAltFt: 165 },
    ],
    evalObjective(ctx) {
      return {
        progress: `MAIL DROPS ${ctx.missionHits}/3`,
        complete: ctx.missionHits >= 3,
        bonus: ctx.missionHits * 240,
      };
    },
  },
  {
    id: 'doctor-ferry',
    index: 4,
    name: 'Doctor Ferry',
    tag: 'SMOOTH MEDEVAC',
    summary: 'Ferry the island physician smoothly: keep bank under 48 deg and airframe stress clean.',
    goalLabel: 'Deliver physician gently to RWY 09',
    parSec: 74,
    baseBonus: 720,
    skyMood: 'midday',
    maxBankDeg: 48,
    evalObjective(ctx) {
      const comfort = Math.max(0, 100 - Math.round(ctx.comfortPenalty));
      return {
        progress: `PATIENT COMFORT ${comfort}%`,
        complete: ctx.clearedCount >= 5 && comfort >= 70,
        bonus: Math.round(comfort * 7.2),
      };
    },
  },
  {
    id: 'survey-rings',
    index: 5,
    name: 'Survey Rings',
    tag: 'BULLSEYE',
    summary: 'Thread rally gates dead-center (within 6.5 m of ring axis) to log aerial reef telemetry.',
    goalLabel: 'Log 5 bullseye gate centers',
    parSec: 76,
    baseBonus: 740,
    skyMood: 'midday',
    evalObjective(ctx) {
      return {
        progress: `BULLSEYES ${ctx.bullseyes}/5`,
        complete: ctx.bullseyes >= 5,
        bonus: ctx.bullseyes * 150,
      };
    },
  },
  {
    id: 'photo-pass',
    index: 6,
    name: 'Photo Pass',
    tag: 'RECON SWEEP',
    summary: 'Capture level low-bank recon passes past the lighthouse, coastal village, and volcano peak.',
    goalLabel: 'Snap 3 stable coastal recon shots',
    parSec: 75,
    baseBonus: 680,
    skyMood: 'midday',
    dropZones: [
      { label: 'Lighthouse Headland', pos: [122, 46, -66], radius: 58, maxBankDeg: 32 },
      { label: 'Coral Village Terrace', pos: [185, 54, 12], radius: 66, maxBankDeg: 32 },
      { label: 'Emerald Peak', pos: [265, 115, -310], radius: 95, maxBankDeg: 34 },
    ],
    evalObjective(ctx) {
      return {
        progress: `RECON SHOTS ${ctx.missionHits}/3`,
        complete: ctx.missionHits >= 3,
        bonus: ctx.missionHits * 230,
      };
    },
  },
  {
    id: 'rescue-pickup',
    index: 7,
    name: 'Rescue Pickup',
    tag: 'SAR LOW-SLOW',
    summary: 'Deploy flaps and orbit low and slow (<92 kt) over the offshore sailboats to winch hikers.',
    goalLabel: 'Complete 2 slow-flight SAR passes',
    parSec: 80,
    baseBonus: 760,
    skyMood: 'midday',
    dropZones: [
      { label: 'North Bay Yacht', pos: [-28, 22, -84], radius: 52, maxSpeedKt: 96 },
      { label: 'South Reef Boat', pos: [44, 22, -28], radius: 52, maxSpeedKt: 96 },
    ],
    evalObjective(ctx) {
      return {
        progress: `SAR RESCUES ${ctx.missionHits}/2`,
        complete: ctx.missionHits >= 2,
        bonus: ctx.missionHits * 380,
      };
    },
  },
  {
    id: 'cargo-balance',
    index: 8,
    name: 'Cargo Balance',
    tag: 'HEAVY CG',
    summary: 'Haul heavy reef-research crates (+22% mass, aft CG trim) without over-G cargo shift.',
    goalLabel: 'Keep cargo intact through course',
    parSec: 82,
    baseBonus: 700,
    skyMood: 'midday',
    cargoLoad: { dragAdd: 0.0009, pitchBias: 0.035, rollInertia: 0.82 },
    evalObjective(ctx) {
      const intact = Math.max(0, 100 - Math.round(ctx.cargoShift));
      return {
        progress: `CARGO BALANCE ${intact}%`,
        complete: ctx.clearedCount >= 6 && intact >= 75,
        bonus: Math.round(intact * 7),
      };
    },
  },
  {
    id: 'storm-run',
    index: 9,
    name: 'Storm Run',
    tag: 'SQUALL GUSTS',
    summary: 'Punch through tropical squall turbulence, wind shear, and +10kt gusts along the coast.',
    goalLabel: 'Survive squall gusts to RWY 09',
    parSec: 76,
    baseBonus: 840,
    skyMood: 'storm',
    gustStrength: 1.0,
    evalObjective(ctx) {
      return {
        progress: `SQUALL GATES ${ctx.clearedCount}/${ctx.gatesTotal}`,
        complete: ctx.clearedCount >= 7,
        bonus: ctx.clearedCount * 95 + (ctx.damageHits === 0 ? 220 : 0),
      };
    },
  },
  {
    id: 'night-lamps',
    index: 10,
    name: 'Night Lamps',
    tag: 'TWILIGHT IFR',
    summary: 'Fly twilight golden beacon rings and line up on the glowing runway lamps of Harbor Strip 09.',
    goalLabel: 'Track twilight beacon rings home',
    parSec: 74,
    baseBonus: 800,
    skyMood: 'twilight',
    evalObjective(ctx) {
      return {
        progress: `BEACONS ${ctx.clearedCount}/${ctx.gatesTotal}`,
        complete: ctx.clearedCount >= 7,
        bonus: ctx.clearedCount * 90 + 180,
      };
    },
  },
  {
    id: 'formation-follow',
    index: 11,
    name: 'Formation Follow',
    tag: 'WINGMAN LEAD',
    summary: 'Hold tight echelon behind the golden lead pace marker through the archipelago circuit.',
    goalLabel: 'Hold 12s inside lead formation box',
    parSec: 72,
    baseBonus: 780,
    skyMood: 'midday',
    formationTargetSec: 12,
    evalObjective(ctx) {
      const sec = Number(ctx.formationSec.toFixed(1));
      return {
        progress: `FORMATION ${Math.min(sec, 12).toFixed(1)}/12.0s`,
        complete: sec >= 12,
        bonus: Math.round(Math.min(sec, 18) * 65),
      };
    },
  },
  {
    id: 'landing-precision',
    index: 12,
    name: 'Landing Precision',
    tag: 'SPOT TOUCHDOWN',
    summary: 'Nail the final approach gates and plant the main wheels right on the RWY 09 touchdown bars.',
    goalLabel: 'Touch down <180 FPM & <3m center',
    parSec: 64,
    baseBonus: 900,
    skyMood: 'midday',
    evalObjective(ctx) {
      const ok = ctx.landingGrade && (ctx.landingGrade.tier === 'S' || ctx.landingGrade.tier === 'A');
      return {
        progress: ctx.clearedCount >= ctx.gatesTotal ? 'ALIGN RWY 09 BARS' : `APPROACH ${ctx.clearedCount}/${ctx.gatesTotal}`,
        complete: !!ok,
        bonus: ok ? 900 : 300,
      };
    },
  },
];

export const MISSION_MAP = Object.fromEntries(MISSION_KINDS.map((m) => [m.id, m]));

// 4 Courses x 12 Mission Kinds x 6 Wind Conditions x 6 Airframe Setups = 1,728 Sorties.
export const SORTIE_COURSES = [
  { id: 'rally', label: 'Coral Loop', routeId: 'rally' },
  { id: 'sprint', label: 'Lighthouse Sprint', routeId: 'sprint' },
  { id: 'atoll', label: 'Atoll Ridge', routeId: 'rally', gateOffsetY: 14 },
  { id: 'harbor', label: 'Harbor Circuit', routeId: 'free' },
];

export const SORTIE_WINDS = [
  { id: 'calm', label: 'Calm 1kt', kt: 1, vec: [0.5, 0, -0.4], gust: 0.1 },
  { id: 'trade', label: 'Trade 4kt', kt: 4, vec: [2.0, 0, -1.2], gust: 0.25 },
  { id: 'cross', label: 'Cross 8kt', kt: 8, vec: [4.2, 0, 2.6], gust: 0.45 },
  { id: 'gusty', label: 'Gusty 12kt', kt: 12, vec: [-5.4, 0, 4.0], gust: 0.7 },
  { id: 'squall', label: 'Squall 16kt', kt: 16, vec: [7.2, 0, 5.2], gust: 1.0 },
  { id: 'shear', label: 'Shear 20kt', kt: 20, vec: [-8.4, 0, -6.0], gust: 1.25 },
];

export const SORTIE_AIRFRAMES = [
  { id: 'extra330', label: 'Extra-330 Aerobatic', thrustMult: 1.04, rollMult: 1.08, dragMult: 0.96, fuelMult: 1.0 },
  { id: 'bush', label: 'Coral Bush STOL', thrustMult: 0.98, rollMult: 0.92, dragMult: 1.08, fuelMult: 1.12 },
  { id: 'mail', label: 'Island Mail Express', thrustMult: 1.08, rollMult: 1.0, dragMult: 0.94, fuelMult: 0.95 },
  { id: 'medevac', label: 'Medevac Long-Tank', thrustMult: 0.96, rollMult: 0.88, dragMult: 1.02, fuelMult: 1.24 },
  { id: 'glider', label: 'Thermal Wing Pro', thrustMult: 0.92, rollMult: 0.96, dragMult: 0.88, fuelMult: 1.08 },
  { id: 'cargo', label: 'Reef Cargo Hauler', thrustMult: 1.02, rollMult: 0.84, dragMult: 1.14, fuelMult: 1.18 },
];

export const TOTAL_SORTIES =
  SORTIE_COURSES.length * MISSION_KINDS.length * SORTIE_WINDS.length * SORTIE_AIRFRAMES.length; // 1728

export function decodeSortie(sortieNumber) {
  const clamped = ((Math.floor(sortieNumber) - 1) % TOTAL_SORTIES + TOTAL_SORTIES) % TOTAL_SORTIES;
  const airframeIdx = clamped % SORTIE_AIRFRAMES.length;
  const windIdx = Math.floor(clamped / SORTIE_AIRFRAMES.length) % SORTIE_WINDS.length;
  const missionIdx = Math.floor(clamped / (SORTIE_AIRFRAMES.length * SORTIE_WINDS.length)) % MISSION_KINDS.length;
  const courseIdx = Math.floor(clamped / (SORTIE_AIRFRAMES.length * SORTIE_WINDS.length * MISSION_KINDS.length)) % SORTIE_COURSES.length;

  const course = SORTIE_COURSES[courseIdx];
  const mission = MISSION_KINDS[missionIdx];
  const wind = SORTIE_WINDS[windIdx];
  const airframe = SORTIE_AIRFRAMES[airframeIdx];

  return {
    number: clamped + 1,
    total: TOTAL_SORTIES,
    code: `CKR-${String(clamped + 1).padStart(4, '0')}`,
    course,
    mission,
    wind,
    airframe,
    courseIdx,
    missionIdx,
    windIdx,
    airframeIdx,
  };
}

export function encodeSortie(courseIdx, missionIdx, windIdx, airframeIdx) {
  const c = ((courseIdx % SORTIE_COURSES.length) + SORTIE_COURSES.length) % SORTIE_COURSES.length;
  const m = ((missionIdx % MISSION_KINDS.length) + MISSION_KINDS.length) % MISSION_KINDS.length;
  const w = ((windIdx % SORTIE_WINDS.length) + SORTIE_WINDS.length) % SORTIE_WINDS.length;
  const a = ((airframeIdx % SORTIE_AIRFRAMES.length) + SORTIE_AIRFRAMES.length) % SORTIE_AIRFRAMES.length;
  return (
    ((c * MISSION_KINDS.length + m) * SORTIE_WINDS.length + w) * SORTIE_AIRFRAMES.length + a + 1
  );
}

// Runtime mission objective tracker wired into main loop.
export function createMissionTracker(sortie) {
  const zones = (sortie.mission.dropZones || []).map((z) => ({ ...z, done: false }));
  return {
    sortie,
    mission: sortie.mission,
    zones,
    missionHits: 0,
    thermalClimbFt: 0,
    bullseyes: 0,
    comfortPenalty: 0,
    cargoShift: 0,
    formationSec: 0,
    leadPos: [0, 48, 0],
    lastEventText: '',

    update(dt, aircraft, time, activeGate) {
      const m = this.mission;
      let eventMsg = null;

      if (aircraft.inThermal && aircraft.vsFpm > 0) {
        this.thermalClimbFt += (aircraft.vsFpm / 60) * dt;
      }

      if (m.id === 'doctor-ferry') {
        const bankDeg = Math.abs((aircraft.roll * 180) / Math.PI);
        if (bankDeg > 48) this.comfortPenalty += (bankDeg - 48) * dt * 0.42;
      }

      if (m.id === 'cargo-balance') {
        const gStress = Math.abs(aircraft.rollInput) + Math.abs(aircraft.pitchInput);
        if (gStress > 1.35) this.cargoShift += (gStress - 1.35) * dt * 11;
      }

      if (m.id === 'formation-follow' && activeGate) {
        // Golden pace marker glides just ahead of the current gate line
        const leadDist = 26 + Math.sin(time * 0.9) * 5;
        this.leadPos = [
          activeGate.pos[0] - activeGate.forward[0] * leadDist,
          activeGate.pos[1] + Math.sin(time * 1.4) * 3.5,
          activeGate.pos[2] - activeGate.forward[2] * leadDist,
        ];
        if (v3Dist(aircraft.pos, this.leadPos) < 34) {
          this.formationSec += dt;
        }
      }

      // Check Mail Drop / Photo Pass / Rescue Pickup zones
      const altFt = aircraft.getAltitudeFt();
      const spdKt = aircraft.getAirspeedKt();
      const bankDeg = Math.abs((aircraft.roll * 180) / Math.PI);
      for (let i = 0; i < this.zones.length; i++) {
        const z = this.zones[i];
        if (z.done) continue;
        const d = Math.hypot(aircraft.pos[0] - z.pos[0], aircraft.pos[2] - z.pos[2]);
        if (d > z.radius) continue;
        if (z.maxAltFt && altFt > z.maxAltFt) continue;
        if (z.maxBankDeg && bankDeg > z.maxBankDeg) continue;
        if (z.maxSpeedKt && spdKt > z.maxSpeedKt) continue;
        z.done = true;
        this.missionHits++;
        eventMsg = `${m.name.toUpperCase()}: ${z.label.toUpperCase()}`;
      }

      return eventMsg;
    },

    evaluate(ctx) {
      return this.mission.evalObjective({
        ...ctx,
        missionHits: this.missionHits,
        thermalClimbFt: this.thermalClimbFt,
        bullseyes: this.bullseyes,
        comfortPenalty: this.comfortPenalty,
        cargoShift: this.cargoShift,
        formationSec: this.formationSec,
      });
    },
  };
}

// Detailed multi-axis Runway 09 landing grading.
export function evaluateLanding(metrics) {
  const absFpm = Math.abs(metrics.sinkFpm);
  const absCenter = Math.abs(metrics.centerOffsetM);
  const zoneDelta = Math.abs(metrics.alongM - 42); // Ideal touchdown zone bars ~42m past threshold
  const absRoll = Math.abs(metrics.rollDeg);
  const spdKt = metrics.speedKt;
  const flapsBonus = metrics.flapsIndex === 2 ? 120 : metrics.flapsIndex === 1 ? 60 : 0;

  const sinkScore = clamp(Math.round(360 - Math.max(0, absFpm - 110) * 0.72), 40, 360);
  const centerScore = clamp(Math.round(240 - absCenter * 22), 20, 240);
  const zoneScore = clamp(Math.round(200 - zoneDelta * 2.2), 20, 200);
  const bankScore = clamp(Math.round(140 - absRoll * 8), 20, 140);
  const speedScore = clamp(Math.round(140 - Math.abs(spdKt - 68) * 3.2), 20, 140);
  const totalLandingBonus = sinkScore + centerScore + zoneScore + bankScore + speedScore + flapsBonus;

  let tier = 'C';
  let label = 'FIRM ARRIVAL';
  if (totalLandingBonus >= 960 && absFpm <= 210 && absCenter <= 3.5) {
    tier = 'S';
    label = 'BUTTER SPOT TOUCHDOWN';
  } else if (totalLandingBonus >= 760 && absFpm <= 360) {
    tier = 'A';
    label = 'CLEAN CENTERLINE LANDING';
  } else if (totalLandingBonus >= 540) {
    tier = 'B';
    label = 'STABLE RUNWAY ARRIVAL';
  }

  return {
    tier,
    label,
    totalLandingBonus,
    sinkFpm: Math.round(metrics.sinkFpm),
    centerOffsetM: Number(absCenter.toFixed(1)),
    alongM: Math.round(metrics.alongM),
    rollDeg: Math.round(absRoll),
    speedKt: Math.round(spdKt),
    flapsUsed: metrics.flapsIndex > 0,
    breakdown: { sinkScore, centerScore, zoneScore, bankScore, speedScore, flapsBonus },
  };
}
