import * as THREE from 'three';
import { BodyMeasurements } from '../types/body';

export interface ZoneDeltas {
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  thigh: number;
}

const NEUTRAL_COLOR = new THREE.Color('#cbd5e1'); // Unchanged studio clay/slate
const LOSS_COLOR = new THREE.Color('#06b6d4'); // Cyan for circumference reduction (-cm)
const GAIN_COLOR = new THREE.Color('#10b981'); // Emerald for circumference gain (+cm)

export function computeZoneDeltas(
  before: BodyMeasurements,
  after: BodyMeasurements,
  blend = 1,
): ZoneDeltas {
  const t = Math.min(1, Math.max(0, blend));
  return {
    chest: (after.chest_cm - before.chest_cm) * t,
    waist: (after.waist_cm - before.waist_cm) * t,
    hip: (after.hip_cm - before.hip_cm) * t,
    arm: (after.arm_cm - before.arm_cm) * t,
    thigh: (after.thigh_cm - before.thigh_cm) * t,
  };
}

/**
 * Map a signed circumference delta (cm) to a smooth RGB heatmap color.
 * - Negative delta (reduction) -> Cyan (#06b6d4)
 * - Zero delta (unchanged)     -> Neutral Slate (#cbd5e1)
 * - Positive delta (gain)      -> Emerald (#10b981)
 */
export function deltaToHeatmapColor(deltaCm: number, maxRangeCm = 6): THREE.Color {
  const out = NEUTRAL_COLOR.clone();
  if (Math.abs(deltaCm) < 0.05) return out;

  const normalized = Math.min(1, Math.abs(deltaCm) / Math.max(0.5, maxRangeCm));
  // Ease-out curve so subtle 0.5-2.0 cm changes are clearly legible
  const strength = Math.pow(normalized, 0.72);

  if (deltaCm < 0) {
    out.lerp(LOSS_COLOR, strength);
  } else {
    out.lerp(GAIN_COLOR, strength);
  }
  return out;
}

function sampleTorsoDeltaAtY(yNorm: number, deltas: ZoneDeltas): number {
  // Anatomical y/heightM anchors:
  // <= 0.515: hip/pelvis | 0.612: waist | 0.732: chest | >= 0.85: neck (neutral 0)
  if (yNorm <= 0.515) {
    return deltas.hip;
  }
  if (yNorm <= 0.612) {
    const t = (yNorm - 0.515) / (0.612 - 0.515);
    return deltas.hip + (deltas.waist - deltas.hip) * t;
  }
  if (yNorm <= 0.732) {
    const t = (yNorm - 0.612) / (0.732 - 0.612);
    return deltas.waist + (deltas.chest - deltas.waist) * t;
  }
  if (yNorm <= 0.85) {
    const t = (yNorm - 0.732) / (0.85 - 0.732);
    return deltas.chest * (1 - t);
  }
  return 0;
}

/**
 * Writes smooth vertical-blended vertex colors onto the sculpted torso BufferGeometry.
 */
export function applyTorsoHeatmapColors(
  geometry: THREE.BufferGeometry,
  heightM: number,
  deltas: ZoneDeltas,
): void {
  const pos = geometry.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    const yNorm = pos.getY(i) / Math.max(0.5, heightM);
    const delta = sampleTorsoDeltaAtY(yNorm, deltas);
    const color = deltaToHeatmapColor(delta);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}

/**
 * Writes uniform vertex colors onto a limb BufferGeometry based on its zone delta.
 */
export function applyUniformHeatmapColor(
  geometry: THREE.BufferGeometry,
  deltaCm: number,
): void {
  const count = geometry.attributes.position.count;
  const color = deltaToHeatmapColor(deltaCm);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}
