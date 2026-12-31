import { describe, expect, it } from 'vitest';
import { DEFAULT_MEASUREMENTS } from '../types/body';
import {
  buildSculptedArmGeometry,
  buildSculptedLegGeometry,
  buildSculptedTorsoGeometry,
  computeAnatomyMetrics,
  solveEllipseSemiAxes,
} from './bodyMeshBuilder';

describe('bodyMeshBuilder', () => {
  it('solves ellipse semi-axes matching Ramanujan circumference', () => {
    const circumferenceM = 0.96;
    const { rx, rz } = solveEllipseSemiAxes(circumferenceM, 0.75);
    const approx =
      Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
    expect(approx).toBeCloseTo(circumferenceM, 5);
  });

  it('produces distinct shoulder and hip proportions across body profiles', () => {
    const masculine = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'masculine');
    const feminine = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'feminine');
    const athletic = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'athletic');
    const neutral = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'neutral');

    expect(masculine.shoulderRx).toBeGreaterThan(feminine.shoulderRx);
    expect(feminine.hip.rx).toBeGreaterThan(masculine.hip.rx);
    expect(athletic.shoulderRx).toBeGreaterThan(neutral.shoulderRx);
  });

  it('builds valid non-empty sculpted BufferGeometries with normals', () => {
    const metrics = computeAnatomyMetrics(DEFAULT_MEASUREMENTS, 'athletic');
    const torso = buildSculptedTorsoGeometry(metrics, 'athletic');
    const arm = buildSculptedArmGeometry(metrics, 1);
    const leg = buildSculptedLegGeometry(metrics, -1);

    expect(torso.attributes.position.count).toBeGreaterThan(200);
    expect(torso.attributes.normal.count).toBe(torso.attributes.position.count);
    expect(arm.attributes.position.count).toBeGreaterThan(100);
    expect(leg.attributes.position.count).toBeGreaterThan(100);

    torso.dispose();
    arm.dispose();
    leg.dispose();
  });
});
