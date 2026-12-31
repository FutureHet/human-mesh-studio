import { describe, expect, it } from 'vitest';
import { DEFAULT_MEASUREMENTS } from '../types/body';
import { buildSculptedTorsoGeometry, computeAnatomyMetrics } from './bodyMeshBuilder';
import {
  applyTorsoHeatmapColors,
  applyUniformHeatmapColor,
  computeZoneDeltas,
  deltaToHeatmapColor,
} from './diffHeatmap';

describe('diffHeatmap', () => {
  it('computes scaled zone deltas between before and after measurements', () => {
    const before = { ...DEFAULT_MEASUREMENTS, waist_cm: 86, chest_cm: 94 };
    const after = { ...DEFAULT_MEASUREMENTS, waist_cm: 80, chest_cm: 98 };

    const full = computeZoneDeltas(before, after, 1);
    expect(full.waist).toBe(-6);
    expect(full.chest).toBe(4);

    const half = computeZoneDeltas(before, after, 0.5);
    expect(half.waist).toBe(-3);
    expect(half.chest).toBe(2);
  });

  it('maps negative, zero, and positive deltas to distinct RGB colors', () => {
    const neutral = deltaToHeatmapColor(0);
    const loss = deltaToHeatmapColor(-5);
    const gain = deltaToHeatmapColor(5);

    expect(loss.b).toBeGreaterThan(gain.b);
    expect(gain.g).toBeGreaterThan(loss.r);
    expect(neutral.r).toBeGreaterThan(loss.r);
    expect(neutral.r).toBeGreaterThan(gain.r);
  });

  it('applies valid vertex color attributes to sculpted torso and limb geometries', () => {
    const metrics = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'neutral');
    const torso = buildSculptedTorsoGeometry(metrics, 'neutral');
    const deltas = { chest: 2.5, waist: -4.0, hip: -1.5, arm: 1.0, thigh: 0 };

    applyTorsoHeatmapColors(torso, metrics.heightM, deltas);
    expect(torso.attributes.color).toBeDefined();
    expect(torso.attributes.color.count).toBe(torso.attributes.position.count);

    applyUniformHeatmapColor(torso, 3.0);
    expect(torso.attributes.color.count).toBe(torso.attributes.position.count);

    torso.dispose();
  });
});
