import { useEffect, useMemo } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { BodyMeasurements, BodyProfile, MeasurementZone } from '../types/body';
import { AnatomyMetrics, computeAnatomyMetrics } from '../utils/bodyMeshBuilder';

interface RingDefinition {
  zone: MeasurementZone;
  label: string;
  valueCm: number;
  center: [number, number, number];
  rx: number;
  rz: number;
  tiltZ: number;
  labelOffset: [number, number, number];
  color: string;
}

function buildEllipseTubeGeometry(
  rx: number,
  rz: number,
  tubeRadius: number,
  segments = 64,
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(theta) * rx, 0, Math.sin(theta) * rz));
  }
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 8, true);
}

interface SingleRingProps {
  def: RingDefinition;
  isHighlighted: boolean;
  anyHighlighted: boolean;
}

function SingleMeasurementRing({ def, isHighlighted, anyHighlighted }: SingleRingProps) {
  const tubeRadius = isHighlighted ? 0.0042 : 0.0024;
  const opacity = isHighlighted ? 0.98 : anyHighlighted ? 0.25 : 0.72;

  const geometry = useMemo(
    () => buildEllipseTubeGeometry(def.rx, def.rz, tubeRadius),
    [def.rx, def.rz, tubeRadius],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <group position={def.center} rotation={[0, 0, def.tiltZ]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={def.color}
          emissive={def.color}
          emissiveIntensity={isHighlighted ? 1.1 : 0.45}
          transparent
          opacity={opacity}
          roughness={0.25}
          metalness={0.1}
        />
      </mesh>

      <Html
        position={def.labelOffset}
        center
        distanceFactor={3.4}
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium backdrop-blur-md transition-all ${
            isHighlighted
              ? 'scale-110 border-cyan-300/80 bg-slate-950/95 text-cyan-200 shadow-lg shadow-cyan-500/30'
              : anyHighlighted
                ? 'border-slate-700/60 bg-slate-950/55 text-slate-400 opacity-50'
                : 'border-slate-700/80 bg-slate-950/85 text-slate-200'
          }`}
        >
          <span className="text-slate-400">{def.label}</span>{' '}
          <span className="text-cyan-300">{def.valueCm.toFixed(1)} cm</span>
        </div>
      </Html>
    </group>
  );
}

function buildRingDefinitions(
  measurements: BodyMeasurements,
  metrics: AnatomyMetrics,
): RingDefinition[] {
  const pad = 0.006; // 6 mm clearance off the skin surface
  const armAbduction = (15 * Math.PI) / 180;

  return [
    {
      zone: 'chest_cm',
      label: 'Chest',
      valueCm: measurements.chest_cm,
      center: [0, metrics.chestY, 0.012],
      rx: metrics.chest.rx * 1.01 + pad,
      rz: metrics.chest.rz * 1.03 + pad,
      tiltZ: 0,
      labelOffset: [-(metrics.chest.rx + 0.14), 0.01, 0],
      color: '#38bdf8',
    },
    {
      zone: 'waist_cm',
      label: 'Waist',
      valueCm: measurements.waist_cm,
      center: [0, metrics.waistY, 0.005],
      rx: metrics.waist.rx + pad,
      rz: metrics.waist.rz + pad,
      tiltZ: 0,
      labelOffset: [metrics.waist.rx + 0.14, 0, 0],
      color: '#34d399',
    },
    {
      zone: 'hip_cm',
      label: 'Hips',
      valueCm: measurements.hip_cm,
      center: [0, metrics.pelvisY, -0.012],
      rx: metrics.hip.rx + pad,
      rz: metrics.hip.rz * 1.02 + pad,
      tiltZ: 0,
      labelOffset: [-(metrics.hip.rx + 0.14), 0, 0],
      color: '#a78bfa',
    },
    {
      zone: 'arm_cm',
      label: 'Arm',
      valueCm: measurements.arm_cm,
      center: metrics.armRingCenter,
      rx: metrics.armR * 1.04 + pad * 0.7,
      rz: metrics.armR * 1.06 + pad * 0.7,
      tiltZ: -armAbduction,
      labelOffset: [metrics.armR + 0.11, 0.01, 0],
      color: '#fbbf24',
    },
    {
      zone: 'thigh_cm',
      label: 'Thigh',
      valueCm: measurements.thigh_cm,
      center: metrics.thighRingCenter,
      rx: metrics.thighR * 1.01 + pad * 0.8,
      rz: metrics.thighR * 1.02 + pad * 0.8,
      tiltZ: 0,
      labelOffset: [metrics.thighR + 0.13, 0, 0],
      color: '#f472b6',
    },
  ];
}

export interface MeasurementRings3DProps {
  measurements: BodyMeasurements;
  profile: BodyProfile;
  activeHighlightZone: MeasurementZone | null;
}

export function MeasurementRings3D({
  measurements,
  profile,
  activeHighlightZone,
}: MeasurementRings3DProps) {
  const metrics = useMemo(
    () => computeAnatomyMetrics(measurements, profile),
    [measurements, profile],
  );

  const rings = useMemo(
    () => buildRingDefinitions(measurements, metrics),
    [measurements, metrics],
  );

  const anyHighlighted = activeHighlightZone !== null;

  return (
    <group>
      {rings.map((def) => (
        <SingleMeasurementRing
          key={def.zone}
          def={def}
          isHighlighted={activeHighlightZone === def.zone}
          anyHighlighted={anyHighlighted}
        />
      ))}
    </group>
  );
}
