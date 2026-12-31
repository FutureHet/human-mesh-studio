import * as THREE from 'three';
import { BodyMeasurements, BodyProfile } from '../types/body';

export interface EllipseRadii {
  rx: number;
  rz: number;
}

export interface AnatomyMetrics {
  heightM: number;
  heightScale: number;
  massFactor: number;
  chest: EllipseRadii;
  waist: EllipseRadii;
  hip: EllipseRadii;
  shoulderRx: number;
  shoulderRz: number;
  neckRx: number;
  neckRz: number;
  headRx: number;
  headRy: number;
  headRz: number;
  armR: number;
  thighR: number;
  shoulderX: number;
  shoulderY: number;
  hipOffsetX: number;
  hipY: number;
  // Anatomical Y coordinates (in meters, resting on y=0) for measurement rings & heatmap zones
  chestY: number;
  waistY: number;
  pelvisY: number;
  armRingCenter: [number, number, number];
  thighRingCenter: [number, number, number];
}

interface ProfileModifier {
  shoulderMult: number;
  chestDepthBias: number;
  hipWidthMult: number;
  waistTaperMult: number;
  pectoralZBias: number;
  gluteZBias: number;
}

const PROFILE_MODIFIERS: Record<BodyProfile, ProfileModifier> = {
  neutral: {
    shoulderMult: 1.17,
    chestDepthBias: 0.0,
    hipWidthMult: 1.0,
    waistTaperMult: 1.0,
    pectoralZBias: 0.012,
    gluteZBias: -0.014,
  },
  athletic: {
    shoulderMult: 1.25,
    chestDepthBias: 0.03,
    hipWidthMult: 0.97,
    waistTaperMult: 0.95,
    pectoralZBias: 0.018,
    gluteZBias: -0.016,
  },
  masculine: {
    shoulderMult: 1.28,
    chestDepthBias: 0.02,
    hipWidthMult: 0.94,
    waistTaperMult: 1.01,
    pectoralZBias: 0.015,
    gluteZBias: -0.012,
  },
  feminine: {
    shoulderMult: 1.07,
    chestDepthBias: 0.04,
    hipWidthMult: 1.07,
    waistTaperMult: 0.92,
    pectoralZBias: 0.022,
    gluteZBias: -0.022,
  },
};

/**
 * Solve semi-axes (rx, rz) of an ellipse given circumference (meters) and depth ratio k = rz / rx
 * using Ramanujan's perimeter approximation.
 */
export function solveEllipseSemiAxes(circumferenceM: number, depthRatio: number): EllipseRadii {
  const k = Math.max(0.4, Math.min(1.35, depthRatio));
  const ramanujan = 3 * (1 + k) - Math.sqrt((3 + k) * (1 + 3 * k));
  const rx = circumferenceM / (Math.PI * ramanujan);
  return { rx, rz: rx * k };
}

export function computeAnatomyMetrics(
  measurements: BodyMeasurements,
  profile: BodyProfile = 'neutral',
): AnatomyMetrics {
  const mod = PROFILE_MODIFIERS[profile];
  const heightM = Math.max(1.2, Math.min(2.3, measurements.height_cm / 100));
  const heightScale = heightM / 1.75;
  const bmi = measurements.weight_kg / (heightM * heightM);
  const massFactor = Math.max(0.8, Math.min(1.35, Math.sqrt(bmi / 23.5)));

  const chestBase = solveEllipseSemiAxes(
    measurements.chest_cm / 100,
    0.72 + mod.chestDepthBias + 0.05 * (massFactor - 1),
  );
  const waistBase = solveEllipseSemiAxes(
    measurements.waist_cm / 100,
    0.76 + 0.07 * (massFactor - 1),
  );
  const hipBase = solveEllipseSemiAxes(
    measurements.hip_cm / 100,
    0.74 + 0.05 * (massFactor - 1),
  );

  const chest: EllipseRadii = { rx: chestBase.rx, rz: chestBase.rz };
  const waist: EllipseRadii = { rx: waistBase.rx * mod.waistTaperMult, rz: waistBase.rz };
  const hip: EllipseRadii = { rx: hipBase.rx * mod.hipWidthMult, rz: hipBase.rz };

  const shoulderRx = Math.max(chest.rx * mod.shoulderMult, waist.rx * 1.24, 0.175);
  const shoulderRz = chest.rz * 0.84;

  const neckRx = 0.032 * heightM * (0.86 + 0.14 * massFactor);
  const neckRz = 0.033 * heightM * (0.86 + 0.14 * massFactor);

  const headRx = 0.044 * heightM * (0.94 + 0.06 * massFactor);
  const headRy = 0.061 * heightM;
  const headRz = 0.051 * heightM * (0.94 + 0.06 * massFactor);

  const armR = Math.max(0.028, measurements.arm_cm / 100 / (2 * Math.PI));
  const thighR = Math.max(0.048, measurements.thigh_cm / 100 / (2 * Math.PI));

  const shoulderX = shoulderRx * 0.89;
  const shoulderY = 0.802 * heightM;
  const hipOffsetX = Math.max(hip.rx * 0.49, thighR * 1.08);
  const hipY = 0.505 * heightM;

  const chestY = 0.732 * heightM;
  const waistY = 0.612 * heightM;
  const pelvisY = 0.515 * heightM;

  // Mid-upper-arm ring center on the right (+X) arm (A-pose angle = 15 deg)
  const armAbduction = (15 * Math.PI) / 180;
  const armUpperDist = 0.135 * heightM;
  const armRingCenter: [number, number, number] = [
    shoulderX + Math.sin(armAbduction) * armUpperDist,
    shoulderY - Math.cos(armAbduction) * armUpperDist,
    -0.004,
  ];

  // Mid-thigh ring center on the right (+X) leg
  const thighRingCenter: [number, number, number] = [hipOffsetX * 0.96, 0.415 * heightM, 0.0];

  return {
    heightM,
    heightScale,
    massFactor,
    chest,
    waist,
    hip,
    shoulderRx,
    shoulderRz,
    neckRx,
    neckRz,
    headRx,
    headRy,
    headRz,
    armR,
    thighR,
    shoulderX,
    shoulderY,
    hipOffsetX,
    hipY,
    chestY,
    waistY,
    pelvisY,
    armRingCenter,
    thighRingCenter,
  };
}

interface LoftRing {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  tiltZ?: number;
}

/**
 * Build a smooth, closed elliptical lofted BufferGeometry from an ordered list of cross-section rings.
 */
function buildLoftedBufferGeometry(rings: LoftRing[], radialSegments = 40): THREE.BufferGeometry {
  const ringCount = rings.length;
  const stride = radialSegments + 1; // Duplicate seam vertex for clean shading
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r += 1) {
    const ring = rings[r];
    const tilt = ring.tiltZ ?? 0;
    const ux = Math.cos(tilt);
    const uy = Math.sin(tilt);
    const vCoord = r / Math.max(1, ringCount - 1);

    for (let s = 0; s <= radialSegments; s += 1) {
      const uCoord = s / radialSegments;
      const theta = uCoord * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const px = ring.x + ux * (ring.rx * cosT);
      const py = ring.y + uy * (ring.rx * cosT);
      const pz = ring.z + ring.rz * sinT;

      positions.push(px, py, pz);
      uvs.push(uCoord, vCoord);
    }
  }

  for (let r = 0; r < ringCount - 1; r += 1) {
    const row0 = r * stride;
    const row1 = (r + 1) * stride;
    for (let s = 0; s < radialSegments; s += 1) {
      const a = row0 + s;
      const b = row1 + s;
      const c = row1 + s + 1;
      const d = row0 + s + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Cap bottom & top smoothly
  const bottomCenterIdx = positions.length / 3;
  positions.push(rings[0].x, rings[0].y, rings[0].z);
  uvs.push(0.5, 0);
  for (let s = 0; s < radialSegments; s += 1) {
    indices.push(bottomCenterIdx, s, s + 1);
  }

  const topCenterIdx = positions.length / 3;
  const lastRing = rings[ringCount - 1];
  positions.push(lastRing.x, lastRing.y, lastRing.z);
  uvs.push(0.5, 1);
  const topRow = (ringCount - 1) * stride;
  for (let s = 0; s < radialSegments; s += 1) {
    indices.push(topCenterIdx, topRow + s + 1, topRow + s);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a continuous sculpted torso from pelvic floor through hips, waist, ribcage,
 * chest, shoulders/clavicle, trapezius, and neck.
 */
export function buildSculptedTorsoGeometry(
  metrics: AnatomyMetrics,
  profile: BodyProfile = 'neutral',
): THREE.BufferGeometry {
  const mod = PROFILE_MODIFIERS[profile];
  const h = metrics.heightM;
  const { hip, waist, chest, shoulderRx, shoulderRz, neckRx, neckRz } = metrics;

  const rings: LoftRing[] = [
    { x: 0, y: 0.448 * h, z: -0.004, rx: hip.rx * 0.44, rz: hip.rz * 0.52 },
    { x: 0, y: 0.472 * h, z: mod.gluteZBias * 0.7, rx: hip.rx * 0.88, rz: hip.rz * 0.92 },
    { x: 0, y: 0.502 * h, z: mod.gluteZBias, rx: hip.rx * 1.0, rz: hip.rz * 1.03 },
    { x: 0, y: 0.535 * h, z: mod.gluteZBias * 0.65, rx: hip.rx * 0.96, rz: hip.rz * 0.97 },
    {
      x: 0,
      y: 0.572 * h,
      z: -0.002,
      rx: hip.rx * 0.45 + waist.rx * 0.55,
      rz: hip.rz * 0.45 + waist.rz * 0.55,
    },
    { x: 0, y: 0.612 * h, z: 0.005, rx: waist.rx * 0.99, rz: waist.rz * 1.0 },
    {
      x: 0,
      y: 0.652 * h,
      z: 0.009,
      rx: waist.rx * 0.62 + chest.rx * 0.38,
      rz: waist.rz * 0.55 + chest.rz * 0.45,
    },
    {
      x: 0,
      y: 0.695 * h,
      z: mod.pectoralZBias * 0.85,
      rx: waist.rx * 0.22 + chest.rx * 0.78,
      rz: waist.rz * 0.18 + chest.rz * 0.82,
    },
    { x: 0, y: 0.732 * h, z: mod.pectoralZBias, rx: chest.rx * 1.01, rz: chest.rz * 1.03 },
    {
      x: 0,
      y: 0.768 * h,
      z: mod.pectoralZBias * 0.55,
      rx: chest.rx * 0.42 + shoulderRx * 0.58,
      rz: chest.rz * 0.95,
    },
    { x: 0, y: 0.802 * h, z: -0.002, rx: shoulderRx * 1.0, rz: shoulderRz * 0.96 },
    { x: 0, y: 0.825 * h, z: -0.004, rx: shoulderRx * 0.72, rz: shoulderRz * 0.78 },
    { x: 0, y: 0.844 * h, z: -0.003, rx: neckRx * 1.32, rz: neckRz * 1.15 },
    { x: 0, y: 0.865 * h, z: -0.001, rx: neckRx * 1.02, rz: neckRz * 1.02 },
    { x: 0, y: 0.896 * h, z: 0.002, rx: neckRx * 0.98, rz: neckRz * 1.0 },
  ];

  return buildLoftedBufferGeometry(rings, 44);
}

/**
 * Builds a smooth lofted arm (deltoid -> biceps -> elbow -> forearm -> wrist -> hand) in an A-pose.
 */
export function buildSculptedArmGeometry(
  metrics: AnatomyMetrics,
  side: -1 | 1,
): THREE.BufferGeometry {
  const h = metrics.heightM;
  const r = metrics.armR;
  const abduction = (15 * Math.PI) / 180;
  const armLen = 0.415 * h;
  const tilt = side * -abduction;

  const sections: Array<[number, number, number, number]> = [
    // [frac, zOff, rx, rz]
    [0.0, -0.005, r * 1.14, r * 1.16],
    [0.09, -0.005, r * 1.1, r * 1.12],
    [0.24, -0.004, r * 1.02, r * 1.04],
    [0.44, -0.008, r * 0.84, r * 0.86], // Elbow
    [0.6, -0.002, r * 0.83, r * 0.81], // Upper forearm
    [0.79, 0.006, r * 0.57, r * 0.52], // Wrist
    [0.88, 0.011, r * 0.72, r * 0.34], // Palm
    [0.96, 0.013, r * 0.58, r * 0.24], // Fingers
    [1.0, 0.014, r * 0.24, r * 0.14], // Fingertips
  ];

  const rings: LoftRing[] = sections.map(([frac, zOff, rx, rz]) => {
    const dist = frac * armLen;
    return {
      x: side * metrics.shoulderX + side * Math.sin(abduction) * dist,
      y: metrics.shoulderY - Math.cos(abduction) * dist,
      z: zOff,
      rx,
      rz,
      tiltZ: tilt,
    };
  });

  return buildLoftedBufferGeometry(rings, 24);
}

/**
 * Builds a smooth lofted leg (hip -> quad -> knee -> calf -> ankle) resting right above the foot.
 */
export function buildSculptedLegGeometry(
  metrics: AnatomyMetrics,
  side: -1 | 1,
): THREE.BufferGeometry {
  const h = metrics.heightM;
  const r = metrics.thighR;
  const hipX = side * metrics.hipOffsetX;
  const ankleX = side * Math.max(metrics.hip.rx * 0.44, 0.056 * h);

  const sections: Array<[number, number, number, number, number]> = [
    // [yFrac, xLerp, zOff, rx, rz]
    [0.505, 0.0, -0.004, r * 1.06, r * 1.07],
    [0.445, 0.16, -0.001, r * 1.03, r * 1.04],
    [0.372, 0.38, 0.003, r * 0.91, r * 0.93],
    [0.285, 0.62, 0.006, r * 0.68, r * 0.72], // Knee
    [0.205, 0.8, -0.009, r * 0.71, r * 0.75], // Gastrocnemius / calf peak
    [0.118, 0.93, -0.006, r * 0.49, r * 0.52],
    [0.048, 1.0, -0.003, r * 0.43, r * 0.46], // Ankle
    [0.014, 1.0, 0.0, r * 0.41, r * 0.44],
  ];

  const rings: LoftRing[] = sections.map(([yFrac, xLerp, zOff, rx, rz]) => ({
    x: hipX * (1 - xLerp) + ankleX * xLerp,
    y: yFrac * h,
    z: zOff,
    rx,
    rz,
  }));

  return buildLoftedBufferGeometry(rings, 26);
}
