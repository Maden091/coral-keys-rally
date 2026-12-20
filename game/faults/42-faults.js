// Catalog of 42 mechanical faults and borrowed field-repair parts.
// Each fault modifies real flight handling, fuel burn, trim, vibration, or instruments.

import { clamp, createRng } from '../math.js';

export const FAULTS_42 = [
  // Wing & control rigging (1-10)
  { id: 'FLT-01', code: 'rigging-port', name: 'Port wing washout rigging', part: 'Field turnbuckle', mods: { rollBias: -0.055, dragAdd: 0.0002 } },
  { id: 'FLT-02', code: 'rigging-stbd', name: 'Starboard wing rigging twist', part: 'Tightened brace', mods: { rollBias: 0.055, dragAdd: 0.0002 } },
  { id: 'FLT-03', code: 'aileron-play', name: 'Aileron bellcrank slack', part: 'Worn bronze bush', mods: { rollMult: 0.86, controlLag: 0.14 } },
  { id: 'FLT-04', code: 'sticky-aileron', name: 'Salt-stiff aileron hinge', part: 'Dry marine pin', mods: { rollMult: 0.82, rollBias: 0.025 } },
  { id: 'FLT-05', code: 'patched-fabric', name: 'Patched wing fabric tape', part: 'Sailcloth patch', mods: { dragAdd: 0.00045, liftMult: 0.95 } },
  { id: 'FLT-06', code: 'flap-bind', name: 'Asymmetric flap actuator bind', part: 'Salvaged servo', mods: { flapDragMult: 1.25, rollBias: -0.03 } },
  { id: 'FLT-07', code: 'wingtip-dent', name: 'Dented port wingtip fairing', part: 'Hammered fairing', mods: { dragAdd: 0.00035, rollBias: -0.03 } },
  { id: 'FLT-08', code: 'trim-tab-bent', name: 'Bent elevator trim tab', part: 'Hand-bent alum', mods: { pitchBias: 0.045 } },
  { id: 'FLT-09', code: 'sluggish-elev', name: 'Stretched elevator cable', part: 'Frayed cable', mods: { pitchMult: 0.84, controlLag: 0.16 } },
  { id: 'FLT-10', code: 'rudder-cable', name: 'Loose rudder return spring', part: 'Borrowed spring', mods: { yawMult: 0.80, yawBias: 0.04 } },

  // Propulsion & borrowed propellers (11-20)
  { id: 'FLT-11', code: 'prop-nick', name: 'Coral gravel propeller nick', part: 'Filed blade tip', mods: { thrustMult: 0.93, vibration: 0.85 } },
  { id: 'FLT-12', code: 'borrowed-prop', name: 'Borrowed utility climb prop', part: 'Cessna 2-blade', mods: { thrustMult: 0.91, dragAdd: 0.0003 } },
  { id: 'FLT-13', code: 'coarse-pitch', name: 'Stiff coarse-pitch prop hub', part: 'Locked governor', mods: { thrustMult: 0.95, fuelBurnMult: 1.08 } },
  { id: 'FLT-14', code: 'rich-mixture', name: 'Stuck rich carb mixture', part: 'Sticky needle', mods: { fuelBurnMult: 1.22, thrustMult: 0.97 } },
  { id: 'FLT-15', code: 'mag-drop', name: 'Left magneto rough drop', part: 'Fouled plug', mods: { thrustMult: 0.92, vibration: 0.7 } },
  { id: 'FLT-16', code: 'cowl-flap', name: 'Jammed open cowl flap', part: 'Wire-tied door', mods: { dragAdd: 0.00055 } },
  { id: 'FLT-17', code: 'exhaust-clamp', name: 'Loose exhaust header clamp', part: 'Hose clamp fix', mods: { vibration: 0.65, thrustMult: 0.96 } },
  { id: 'FLT-18', code: 'throttle-creep', name: 'Friction-loose throttle lever', part: 'Worn nut', mods: { throttleCreep: -0.018 } },
  { id: 'FLT-19', code: 'intake-filter', name: 'Salt-caked air intake filter', part: 'Rinsed foam', mods: { thrustMult: 0.94 } },
  { id: 'FLT-20', code: 'oil-cooler', name: 'Oversized borrowed oil cooler', part: 'Marine cooler', mods: { dragAdd: 0.0004, thrustMult: 0.98 } },

  // Fuel & weight/balance (21-28)
  { id: 'FLT-21', code: 'fuel-leak', name: 'Seeping wing-root fuel gasket', part: 'Cork seal', mods: { fuelLeakRate: 0.0028 } },
  { id: 'FLT-22', code: 'vent-siphon', name: 'Siphoning tank vent cap', part: 'Borrowed cap', mods: { fuelLeakRate: 0.0022 } },
  { id: 'FLT-23', code: 'unbalanced-tank', name: 'Imbalanced port aux tank', part: 'Transfer valve', mods: { rollBias: -0.048, fuelBurnMult: 1.05 } },
  { id: 'FLT-24', code: 'aft-ballast', name: 'Aft tool-box CG shift', part: 'Strap ballast', mods: { pitchBias: 0.038, pitchMult: 1.08 } },
  { id: 'FLT-25', code: 'fwd-ballast', name: 'Nose-heavy battery swap', part: 'Truck battery', mods: { pitchBias: -0.042, liftMult: 0.96 } },
  { id: 'FLT-26', code: 'heavy-spares', name: 'Stowed spare crate drag', part: 'Belly pod', mods: { dragAdd: 0.0005, rollMult: 0.92 } },
  { id: 'FLT-27', code: 'fuel-gauge-off', name: 'Sticking fuel float sender', part: 'Bent float arm', mods: { fuelBurnMult: 1.12 } },
  { id: 'FLT-28', code: 'primer-seep', name: 'Unlocked engine primer', part: 'Dry O-ring', mods: { fuelBurnMult: 1.15, vibration: 0.35 } },

  // Instruments & avionics drift (29-36)
  { id: 'FLT-29', code: 'gyro-drift', name: 'Heading gyro precession drift', part: 'Worn vacuum pump', mods: { gyroDriftRate: 0.42 } },
  { id: 'FLT-30', code: 'ai-lag', name: 'Sluggish attitude cage', part: 'Old horizon', mods: { aiRollOffset: 0.07 } },
  { id: 'FLT-31', code: 'pitot-salt', name: 'Salt-crust pitot tube', part: 'Unheated probe', mods: { asiBiasKt: -5 } },
  { id: 'FLT-32', code: 'static-port', name: 'Partially blocked static vent', part: 'Taped port', mods: { altBiasFt: 28 } },
  { id: 'FLT-33', code: 'vsi-lag', name: 'Damped VSI capillary leak', part: 'Surplus VSI', mods: { vsiScale: 0.84 } },
  { id: 'FLT-34', code: 'compass-dev', name: 'Uncompensated mag compass', part: 'Cargo magnets', mods: { gyroDriftRate: -0.28 } },
  { id: 'FLT-35', code: 'dim-bus', name: 'Alternator voltage dip', part: 'Rewound stator', mods: { vibration: 0.25, throttleCreep: -0.008 } },
  { id: 'FLT-36', code: 'canopy-latch', name: 'Whistling canopy seal gap', part: 'Rubber strip', mods: { dragAdd: 0.0003, vibration: 0.4 } },

  // Landing gear & structural borrowed parts (37-42)
  { id: 'FLT-37', code: 'bent-spat', name: 'Cracked right wheel spat', part: 'Fiberglass wrap', mods: { dragAdd: 0.00045, yawBias: 0.03 } },
  { id: 'FLT-38', code: 'missing-spat', name: 'Removed port wheel fairing', part: 'Bare strut', mods: { dragAdd: 0.00052, yawBias: -0.032 } },
  { id: 'FLT-39', code: 'tailwheel-shim', name: 'Tailwheel steering shimmy', part: 'Loose chain', mods: { yawBias: 0.025, dragAdd: 0.0002 } },
  { id: 'FLT-40', code: 'strut-bungee', name: 'Soft borrowed gear bungee', part: 'Dock bungee', mods: { dragAdd: 0.00025, pitchBias: -0.02 } },
  { id: 'FLT-41', code: 'spinner-wobble', name: 'Out-of-true chrome spinner', part: 'Shimmed cone', mods: { vibration: 0.9, thrustMult: 0.96 } },
  { id: 'FLT-42', code: 'vortex-tape', name: 'Borrowed wing vortex strips', part: 'Glider tape', mods: { liftMult: 1.07, dragAdd: 0.00035 } },
];

export const FAULT_COUNT = FAULTS_42.length; // 42

// Deterministically select 0..2 active field faults for a given sortie number.
export function rollFaultsForSortie(sortieNumber, windIdx) {
  const rng = createRng(sortieNumber * 7919 + 421);
  // Calm rally sortie #1 starts clean (or 1 light borrowed part); tougher winds add 1-2 faults
  const count = sortieNumber === 1 ? 1 : windIdx >= 3 ? 2 : rng() < 0.72 ? 1 : 0;
  const picked = [];
  const used = new Set();
  while (picked.length < count) {
    const idx = Math.floor(rng() * FAULTS_42.length);
    if (used.has(idx)) continue;
    used.add(idx);
    picked.push(FAULTS_42[idx]);
  }
  return picked;
}

// Merge active faults into one clean physics & avionics modifier object.
export function combineFaultModifiers(activeFaults, elapsedSec = 0) {
  const out = {
    rollBias: 0,
    pitchBias: 0,
    yawBias: 0,
    rollMult: 1,
    pitchMult: 1,
    yawMult: 1,
    thrustMult: 1,
    liftMult: 1,
    dragAdd: 0,
    flapDragMult: 1,
    fuelBurnMult: 1,
    fuelLeakRate: 0,
    throttleCreep: 0,
    controlLag: 0,
    vibration: 0,
    gyroDriftDeg: 0,
    aiRollOffset: 0,
    asiBiasKt: 0,
    altBiasFt: 0,
    vsiScale: 1,
  };

  for (let i = 0; i < activeFaults.length; i++) {
    const m = activeFaults[i].mods;
    if (m.rollBias) out.rollBias += m.rollBias;
    if (m.pitchBias) out.pitchBias += m.pitchBias;
    if (m.yawBias) out.yawBias += m.yawBias;
    if (m.rollMult) out.rollMult *= m.rollMult;
    if (m.pitchMult) out.pitchMult *= m.pitchMult;
    if (m.yawMult) out.yawMult *= m.yawMult;
    if (m.thrustMult) out.thrustMult *= m.thrustMult;
    if (m.liftMult) out.liftMult *= m.liftMult;
    if (m.dragAdd) out.dragAdd += m.dragAdd;
    if (m.flapDragMult) out.flapDragMult *= m.flapDragMult;
    if (m.fuelBurnMult) out.fuelBurnMult *= m.fuelBurnMult;
    if (m.fuelLeakRate) out.fuelLeakRate += m.fuelLeakRate;
    if (m.throttleCreep) out.throttleCreep += m.throttleCreep;
    if (m.controlLag) out.controlLag = Math.min(0.45, out.controlLag + m.controlLag);
    if (m.vibration) out.vibration += m.vibration;
    if (m.gyroDriftRate) out.gyroDriftDeg += m.gyroDriftRate * elapsedSec;
    if (m.aiRollOffset) out.aiRollOffset += m.aiRollOffset;
    if (m.asiBiasKt) out.asiBiasKt += m.asiBiasKt;
    if (m.altBiasFt) out.altBiasFt += m.altBiasFt;
    if (m.vsiScale) out.vsiScale *= m.vsiScale;
  }

  out.thrustMult = clamp(out.thrustMult, 0.72, 1.15);
  out.rollMult = clamp(out.rollMult, 0.65, 1.15);
  out.pitchMult = clamp(out.pitchMult, 0.65, 1.15);
  return out;
}
