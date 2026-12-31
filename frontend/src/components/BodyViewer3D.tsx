import {
  Component,
  ComponentRef,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box, Eye, Flame, Grid3X3, Layers, Ruler } from 'lucide-react';
import { useBodyStore } from '../store/useBodyStore';
import { BodyMeasurements, BodyProfile } from '../types/body';
import {
  buildSculptedArmGeometry,
  buildSculptedLegGeometry,
  buildSculptedTorsoGeometry,
  computeAnatomyMetrics,
} from '../utils/bodyMeshBuilder';
import {
  applyTorsoHeatmapColors,
  applyUniformHeatmapColor,
  computeZoneDeltas,
  ZoneDeltas,
} from '../utils/diffHeatmap';
import { MeasurementRings3D } from './MeasurementRings3D';

type CameraPreset = 'front' | 'side' | 'back' | 'threeQuarter';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  threeQuarter: { label: '3/4', position: [1.85, 1.32, 2.35], target: [0, 0.92, 0] },
  front: { label: 'Front', position: [0, 1.15, 2.75], target: [0, 0.92, 0] },
  side: { label: 'Side', position: [2.75, 1.15, 0], target: [0, 0.92, 0] },
  back: { label: 'Back', position: [0, 1.15, -2.75], target: [0, 0.92, 0] },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateMeasurements(
  a: BodyMeasurements,
  b: BodyMeasurements,
  t: number,
): BodyMeasurements {
  return {
    height_cm: lerp(a.height_cm, b.height_cm, t),
    weight_kg: lerp(a.weight_kg, b.weight_kg, t),
    chest_cm: lerp(a.chest_cm, b.chest_cm, t),
    waist_cm: lerp(a.waist_cm, b.waist_cm, t),
    hip_cm: lerp(a.hip_cm, b.hip_cm, t),
    arm_cm: lerp(a.arm_cm, b.arm_cm, t),
    thigh_cm: lerp(a.thigh_cm, b.thigh_cm, t),
  };
}

interface ParametricHumanMeshProps {
  measurements: BodyMeasurements;
  profile: BodyProfile;
  wireframe?: boolean;
  ghost?: boolean;
  heatmapDeltas?: ZoneDeltas | null;
}

function ParametricHumanMesh({
  measurements,
  profile,
  wireframe = false,
  ghost = false,
  heatmapDeltas = null,
}: ParametricHumanMeshProps) {
  const metrics = useMemo(
    () => computeAnatomyMetrics(measurements, profile),
    [measurements, profile],
  );

  const useHeatmap = Boolean(heatmapDeltas && !ghost && !wireframe);

  const geometries = useMemo(() => {
    const torso = buildSculptedTorsoGeometry(metrics, profile);
    const leftArm = buildSculptedArmGeometry(metrics, -1);
    const rightArm = buildSculptedArmGeometry(metrics, 1);
    const leftLeg = buildSculptedLegGeometry(metrics, -1);
    const rightLeg = buildSculptedLegGeometry(metrics, 1);

    if (useHeatmap && heatmapDeltas) {
      applyTorsoHeatmapColors(torso, metrics.heightM, heatmapDeltas);
      applyUniformHeatmapColor(leftArm, heatmapDeltas.arm);
      applyUniformHeatmapColor(rightArm, heatmapDeltas.arm);
      applyUniformHeatmapColor(leftLeg, heatmapDeltas.thigh);
      applyUniformHeatmapColor(rightLeg, heatmapDeltas.thigh);
    }

    return { torso, leftArm, rightArm, leftLeg, rightLeg };
  }, [metrics, profile, useHeatmap, heatmapDeltas]);

  useEffect(() => {
    return () => {
      geometries.torso.dispose();
      geometries.leftArm.dispose();
      geometries.rightArm.dispose();
      geometries.leftLeg.dispose();
      geometries.rightLeg.dispose();
    };
  }, [geometries]);

  const materialProps = useMemo(
    () =>
      ghost
        ? {
            color: '#22d3ee',
            roughness: 0.5,
            metalness: 0.1,
            wireframe: true,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            vertexColors: false,
          }
        : {
            color: useHeatmap ? '#ffffff' : wireframe ? '#38bdf8' : '#cbd5e1',
            roughness: 0.42,
            metalness: 0.14,
            wireframe,
            transparent: false,
            opacity: 1,
            depthWrite: true,
            vertexColors: useHeatmap,
          },
    [ghost, wireframe, useHeatmap],
  );

  const neutralMaterialProps = useMemo(
    () => ({
      ...materialProps,
      color: ghost ? '#22d3ee' : wireframe ? '#38bdf8' : '#cbd5e1',
      vertexColors: false,
    }),
    [materialProps, ghost, wireframe],
  );

  const h = metrics.heightM;
  const ankleX = Math.max(metrics.hip.rx * 0.44, 0.056 * h);
  const footW = Math.max(0.025 * h, metrics.thighR * 0.46);
  const footH = 0.024 * h;
  const footLen = 0.142 * h;

  return (
    <group>
      {/* Continuous Sculpted Torso, Shoulders & Neck */}
      <mesh geometry={geometries.torso} castShadow={!ghost} receiveShadow={!ghost}>
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Head */}
      <mesh
        position={[0, 0.938 * h, 0.008 * h]}
        scale={[metrics.headRx, metrics.headRy, metrics.headRz]}
        castShadow={!ghost}
        receiveShadow={!ghost}
      >
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial {...neutralMaterialProps} />
      </mesh>

      {/* Sculpted Left & Right Arms */}
      <mesh geometry={geometries.leftArm} castShadow={!ghost} receiveShadow={!ghost}>
        <meshStandardMaterial {...materialProps} />
      </mesh>
      <mesh geometry={geometries.rightArm} castShadow={!ghost} receiveShadow={!ghost}>
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Sculpted Left & Right Legs */}
      <mesh geometry={geometries.leftLeg} castShadow={!ghost} receiveShadow={!ghost}>
        <meshStandardMaterial {...materialProps} />
      </mesh>
      <mesh geometry={geometries.rightLeg} castShadow={!ghost} receiveShadow={!ghost}>
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Left & Right Feet resting flush at y = 0 */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`foot-${side}`}
          position={[side * ankleX, footH * 0.85, footLen * 0.24]}
          scale={[footW, footH, footLen * 0.5]}
          castShadow={!ghost}
          receiveShadow={!ghost}
        >
          <sphereGeometry args={[1, 20, 14]} />
          <meshStandardMaterial {...neutralMaterialProps} />
        </mesh>
      ))}
    </group>
  );
}

interface BackendGlbMeshProps {
  url: string;
  wireframe: boolean;
  onError: () => void;
}

function BackendGlbMesh({ url, wireframe, onError }: BackendGlbMeshProps) {
  const [scene, setScene] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();

    loader.load(
      url,
      (gltf) => {
        if (!active) return;
        const root = gltf.scene.clone(true);

        // Normalize model height & center on floor (y = 0)
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        if (size.y > 0.001) {
          const targetHeight = 1.82;
          const scale = targetHeight / size.y;
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        }

        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material) {
              const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of materials) {
                if ('wireframe' in mat) {
                  (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
                }
              }
            }
          }
        });

        setScene(root);
      },
      undefined,
      () => {
        if (active) {
          onError();
        }
      },
    );

    return () => {
      active = false;
    };
  }, [url, wireframe, onError]);

  if (!scene) return null;
  return <primitive object={scene} />;
}

interface GlbErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface GlbErrorBoundaryState {
  hasError: boolean;
}

class GlbErrorBoundary extends Component<GlbErrorBoundaryProps, GlbErrorBoundaryState> {
  constructor(props: GlbErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): GlbErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Gracefully fall back to live parametric engine
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface CameraRigProps {
  preset: CameraPreset;
  presetVersion: number;
}

function CameraRig({ preset, presetVersion }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();

  useEffect(() => {
    const config = CAMERA_PRESETS[preset];
    camera.position.set(...config.position);
    camera.lookAt(...config.target);
    if (controlsRef.current) {
      controlsRef.current.target.set(...config.target);
      controlsRef.current.update();
    }
  }, [preset, presetVersion, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      minDistance={1.4}
      maxDistance={5.2}
      minPolarAngle={0.25}
      maxPolarAngle={Math.PI / 2 + 0.08}
      target={[0, 0.92, 0]}
    />
  );
}

export function BodyViewer3D() {
  const measurements = useBodyStore((state) => state.measurements);
  const bodyProfile = useBodyStore((state) => state.bodyProfile);
  const snapshots = useBodyStore((state) => state.snapshots);
  const compareSnapshotId = useBodyStore((state) => state.compareSnapshotId);
  const compareBlend = useBodyStore((state) => state.compareBlend);
  const customGlbUrl = useBodyStore((state) => state.customGlbUrl);
  const useBackendMesh = useBodyStore((state) => state.useBackendMesh);
  const setUseBackendMesh = useBodyStore((state) => state.setUseBackendMesh);
  const showMeasurementRings = useBodyStore((state) => state.showMeasurementRings);
  const setShowMeasurementRings = useBodyStore((state) => state.setShowMeasurementRings);
  const showDiffHeatmap = useBodyStore((state) => state.showDiffHeatmap);
  const setShowDiffHeatmap = useBodyStore((state) => state.setShowDiffHeatmap);
  const activeHighlightZone = useBodyStore((state) => state.activeHighlightZone);

  const [wireframe, setWireframe] = useState(false);
  const [showGhost, setShowGhost] = useState(true);
  const [preset, setPreset] = useState<CameraPreset>('threeQuarter');
  const [presetVersion, setPresetVersion] = useState(0);
  const [glbFailed, setGlbFailed] = useState(false);

  useEffect(() => {
    setGlbFailed(false);
  }, [customGlbUrl]);

  const compareSnapshot = useMemo(
    () => snapshots.find((s) => s.id === compareSnapshotId) ?? null,
    [snapshots, compareSnapshotId],
  );

  const displayedMeasurements = useMemo(() => {
    if (!compareSnapshot) return measurements;
    return interpolateMeasurements(compareSnapshot.measurements, measurements, compareBlend);
  }, [compareSnapshot, measurements, compareBlend]);

  const activeHeatmapDeltas = useMemo(() => {
    if (!compareSnapshot || !showDiffHeatmap) return null;
    // Show full snapshot delta when blend is 0 so users immediately see the diff map,
    // or scaled delta as they scrub through the transformation.
    const effectiveBlend = compareBlend > 0.02 ? compareBlend : 1;
    return computeZoneDeltas(compareSnapshot.measurements, measurements, effectiveBlend);
  }, [compareSnapshot, showDiffHeatmap, measurements, compareBlend]);

  const canShowBackendMesh = Boolean(customGlbUrl && useBackendMesh && !glbFailed);

  const selectPreset = (next: CameraPreset) => {
    setPreset(next);
    setPresetVersion((v) => v + 1);
  };

  return (
    <div className="relative flex h-[480px] w-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 shadow-2xl lg:h-full lg:min-h-[640px]">
      {/* Top Overlay Toolbar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-950/80 p-1 backdrop-blur-md">
          {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => selectPreset(key)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                preset === key
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
              }`}
            >
              {CAMERA_PRESETS[key].label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {customGlbUrl && (
            <button
              type="button"
              onClick={() => setUseBackendMesh(!useBackendMesh)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition ${
                canShowBackendMesh
                  ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                  : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:text-cyan-300'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>{canShowBackendMesh ? 'Backend GLB' : 'Live Parametric'}</span>
            </button>
          )}

          {compareSnapshot && !canShowBackendMesh && (
            <>
              <button
                type="button"
                onClick={() => setShowDiffHeatmap(!showDiffHeatmap)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition ${
                  showDiffHeatmap
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-950/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Heatmap</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGhost((g) => !g)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition ${
                  showGhost
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-950/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Ghost</span>
              </button>
            </>
          )}

          {!canShowBackendMesh && (
            <button
              type="button"
              onClick={() => setShowMeasurementRings(!showMeasurementRings)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition ${
                showMeasurementRings
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700 bg-slate-950/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              <span>Rings</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition ${
              wireframe
                ? 'border-cyan-500/40 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:text-cyan-300'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            <span>Wireframe</span>
          </button>
        </div>
      </div>

      {/* 3D Canvas */}
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: CAMERA_PRESETS.threeQuarter.position, fov: 38 }}
        className="h-full w-full"
      >
        <color attach="background" args={['#020617']} />
        <fog attach="fog" args={['#020617', 6.5, 13]} />

        {/* 3-Point Studio Lighting (no external HDRI network calls) */}
        <ambientLight intensity={0.42} />
        <hemisphereLight args={['#e2e8f0', '#0f172a', 0.65]} />
        <directionalLight
          position={[3.2, 4.5, 3.5]}
          intensity={1.55}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          color="#fff7ed"
        />
        <directionalLight position={[-3.2, 2.5, 2.0]} intensity={0.75} color="#38bdf8" />
        <directionalLight position={[0.4, 3.0, -3.5]} intensity={0.85} color="#818cf8" />

        {canShowBackendMesh && customGlbUrl ? (
          <GlbErrorBoundary
            fallback={
              <ParametricHumanMesh
                measurements={displayedMeasurements}
                profile={bodyProfile}
                wireframe={wireframe}
              />
            }
          >
            <BackendGlbMesh
              url={customGlbUrl}
              wireframe={wireframe}
              onError={() => {
                setGlbFailed(true);
                setUseBackendMesh(false);
              }}
            />
          </GlbErrorBoundary>
        ) : (
          <>
            <ParametricHumanMesh
              measurements={displayedMeasurements}
              profile={bodyProfile}
              wireframe={wireframe}
              heatmapDeltas={activeHeatmapDeltas}
            />
            {compareSnapshot && showGhost && (
              <ParametricHumanMesh
                measurements={compareSnapshot.measurements}
                profile={bodyProfile}
                ghost
              />
            )}
            {showMeasurementRings && (
              <MeasurementRings3D
                measurements={displayedMeasurements}
                profile={bodyProfile}
                activeHighlightZone={activeHighlightZone}
              />
            )}
          </>
        )}

        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.55}
          scale={5.5}
          blur={2.2}
          far={2.6}
          color="#020617"
        />
        <Grid
          position={[0, 0, 0]}
          args={[10, 10]}
          cellSize={0.35}
          cellThickness={0.6}
          cellColor="#1e293b"
          sectionSize={1.4}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={7.5}
          fadeStrength={1.5}
          infiniteGrid
        />

        <CameraRig preset={preset} presetVersion={presetVersion} />
      </Canvas>

      {/* DEXA Diff Heatmap Legend */}
      {activeHeatmapDeltas && !canShowBackendMesh && !wireframe && (
        <div className="pointer-events-none absolute bottom-11 left-4 z-10 flex items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/85 px-3 py-1.5 text-[11px] backdrop-blur-md">
          <span className="font-mono text-cyan-300">-6 cm</span>
          <div className="h-2 w-24 rounded-full bg-gradient-to-r from-cyan-500 via-slate-300 to-emerald-500" />
          <span className="font-mono text-emerald-300">+6 cm</span>
          <span className="ml-1 text-slate-400">Surface Δ</span>
        </div>
      )}

      {/* Bottom HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent px-4 py-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Eye className="h-3.5 w-3.5 text-cyan-400" />
          <span>
            {canShowBackendMesh
              ? 'Viewing backend deformed GLB mesh'
              : compareSnapshot
                ? `Morphing: ${compareSnapshot.label} → Current (${Math.round(compareBlend * 100)}%)`
                : 'Live local 3D parametric mesh · Drag to orbit · Scroll to zoom'}
          </span>
        </div>
        <div className="font-mono text-[11px] text-slate-300">
          {displayedMeasurements.height_cm.toFixed(0)} cm ·{' '}
          {displayedMeasurements.weight_kg.toFixed(1)} kg · Waist{' '}
          {displayedMeasurements.waist_cm.toFixed(1)} cm
        </div>
      </div>
    </div>
  );
}
