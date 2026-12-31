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
import { Box, Eye, Grid3X3, Layers } from 'lucide-react';
import { useBodyStore } from '../store/useBodyStore';
import { BodyMeasurements } from '../types/body';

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
  wireframe?: boolean;
  ghost?: boolean;
}

function ParametricHumanMesh({
  measurements,
  wireframe = false,
  ghost = false,
}: ParametricHumanMeshProps) {
  const heightScale = Math.max(0.75, Math.min(1.25, measurements.height_cm / 175));
  const bmi = measurements.weight_kg / Math.pow(measurements.height_cm / 100, 2);
  const massFactor = Math.max(0.84, Math.min(1.26, Math.sqrt(bmi / 23.5)));

  // Convert circumferences (cm) into effective meters radii
  const chestR = (measurements.chest_cm / (2 * Math.PI) / 100) * (0.9 + 0.1 * massFactor);
  const waistR = (measurements.waist_cm / (2 * Math.PI) / 100) * (0.9 + 0.1 * massFactor);
  const hipR = (measurements.hip_cm / (2 * Math.PI) / 100) * (0.9 + 0.1 * massFactor);
  const armR = Math.max(0.032, (measurements.arm_cm / (2 * Math.PI) / 100) * 0.92);
  const thighR = Math.max(0.055, (measurements.thigh_cm / (2 * Math.PI) / 100) * 0.92);

  // Elliptical torso aspect ratio (wider side-to-side, slightly flatter front-to-back)
  const torsoWidthScale = 1.18;
  const torsoDepthScale = 0.82;

  const shoulderWidthX = Math.max(chestR * torsoWidthScale + 0.045, 0.195);
  const hipOffsetX = Math.max(hipR * torsoWidthScale * 0.56, 0.092);

  const torsoGeometry = useMemo(() => {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(hipR * 0.72, 0.03),
      new THREE.Vector2(hipR * 0.98, 0.11),
      new THREE.Vector2(hipR * 0.95, 0.19),
      new THREE.Vector2(waistR * 0.96, 0.28),
      new THREE.Vector2(waistR * 0.92, 0.36),
      new THREE.Vector2((waistR * 0.4 + chestR * 0.6), 0.47),
      new THREE.Vector2(chestR * 1.03, 0.57),
      new THREE.Vector2(chestR * 1.05, 0.64),
      new THREE.Vector2(chestR * 0.88, 0.70),
      new THREE.Vector2(0.068 * massFactor, 0.74),
      new THREE.Vector2(0.055 * massFactor, 0.77),
    ];
    const geom = new THREE.LatheGeometry(profile, 40);
    geom.computeVertexNormals();
    return geom;
  }, [chestR, waistR, hipR, massFactor]);

  useEffect(() => {
    return () => {
      torsoGeometry.dispose();
    };
  }, [torsoGeometry]);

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
          }
        : {
            color: wireframe ? '#38bdf8' : '#cbd5e1',
            roughness: 0.42,
            metalness: 0.14,
            wireframe,
            transparent: false,
            opacity: 1,
            depthWrite: true,
          },
    [ghost, wireframe],
  );

  const neckRadius = 0.054 * (0.85 + 0.15 * massFactor);
  const headRadiusX = 0.088 * (0.94 + 0.06 * massFactor);
  const headRadiusY = 0.112;
  const headRadiusZ = 0.098 * (0.94 + 0.06 * massFactor);

  const upperArmTopR = armR * 0.98;
  const upperArmBotR = armR * 0.78;
  const forearmTopR = armR * 0.76;
  const forearmBotR = armR * 0.56;

  const thighTopR = thighR * 0.98;
  const thighBotR = thighR * 0.68;
  const calfTopR = thighR * 0.64;
  const calfBotR = thighR * 0.44;

  return (
    <group scale={[1, heightScale, 1]}>
      {/* Sculpted Torso */}
      <mesh
        geometry={torsoGeometry}
        position={[0, 0.82, 0]}
        scale={[torsoWidthScale, 1, torsoDepthScale]}
        castShadow={!ghost}
        receiveShadow={!ghost}
      >
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Neck */}
      <mesh position={[0, 1.60, 0]} castShadow={!ghost} receiveShadow={!ghost}>
        <cylinderGeometry args={[neckRadius * 0.92, neckRadius * 1.06, 0.11, 24]} />
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Head */}
      <mesh
        position={[0, 1.74, 0.008]}
        scale={[headRadiusX, headRadiusY, headRadiusZ]}
        castShadow={!ghost}
        receiveShadow={!ghost}
      >
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial {...materialProps} />
      </mesh>

      {/* Left & Right Arms */}
      {([-1, 1] as const).map((side) => (
        <group key={`arm-${side}`} position={[side * shoulderWidthX, 1.49, 0]}>
          {/* Shoulder Deltoid */}
          <mesh castShadow={!ghost} receiveShadow={!ghost}>
            <sphereGeometry args={[upperArmTopR * 1.06, 20, 16]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Upper Arm */}
          <group rotation={[0, 0, side * 0.13]}>
            <mesh position={[0, -0.15, 0]} castShadow={!ghost} receiveShadow={!ghost}>
              <cylinderGeometry args={[upperArmTopR, upperArmBotR, 0.30, 22]} />
              <meshStandardMaterial {...materialProps} />
            </mesh>

            {/* Elbow */}
            <mesh position={[0, -0.305, 0]} castShadow={!ghost} receiveShadow={!ghost}>
              <sphereGeometry args={[upperArmBotR * 0.98, 18, 14]} />
              <meshStandardMaterial {...materialProps} />
            </mesh>

            {/* Forearm */}
            <group position={[0, -0.305, 0]} rotation={[0.06, 0, -side * 0.04]}>
              <mesh position={[0, -0.135, 0]} castShadow={!ghost} receiveShadow={!ghost}>
                <cylinderGeometry args={[forearmTopR, forearmBotR, 0.27, 20]} />
                <meshStandardMaterial {...materialProps} />
              </mesh>

              {/* Hand */}
              <mesh
                position={[0, -0.305, 0.01]}
                scale={[forearmBotR * 0.95, 0.062, forearmBotR * 0.65]}
                castShadow={!ghost}
                receiveShadow={!ghost}
              >
                <sphereGeometry args={[1, 16, 14]} />
                <meshStandardMaterial {...materialProps} />
              </mesh>
            </group>
          </group>
        </group>
      ))}

      {/* Left & Right Legs */}
      {([-1, 1] as const).map((side) => (
        <group key={`leg-${side}`} position={[side * hipOffsetX, 0.86, 0]}>
          {/* Hip Joint */}
          <mesh castShadow={!ghost} receiveShadow={!ghost}>
            <sphereGeometry args={[thighTopR * 0.96, 20, 16]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Thigh */}
          <mesh position={[0, -0.21, 0]} castShadow={!ghost} receiveShadow={!ghost}>
            <cylinderGeometry args={[thighTopR, thighBotR, 0.42, 24]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Knee */}
          <mesh position={[0, -0.425, 0.008]} castShadow={!ghost} receiveShadow={!ghost}>
            <sphereGeometry args={[thighBotR * 0.95, 18, 14]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Calf / Shin */}
          <mesh position={[0, -0.635, -0.004]} castShadow={!ghost} receiveShadow={!ghost}>
            <cylinderGeometry args={[calfTopR, calfBotR, 0.40, 22]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Ankle */}
          <mesh position={[0, -0.835, 0]} castShadow={!ghost} receiveShadow={!ghost}>
            <sphereGeometry args={[calfBotR * 0.92, 16, 12]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>

          {/* Foot */}
          <mesh
            position={[0, -0.845, 0.055]}
            scale={[calfBotR * 1.05, 0.028, 0.115]}
            castShadow={!ghost}
            receiveShadow={!ghost}
          >
            <sphereGeometry args={[1, 18, 14]} />
            <meshStandardMaterial {...materialProps} />
          </mesh>
        </group>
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
  const snapshots = useBodyStore((state) => state.snapshots);
  const compareSnapshotId = useBodyStore((state) => state.compareSnapshotId);
  const compareBlend = useBodyStore((state) => state.compareBlend);
  const customGlbUrl = useBodyStore((state) => state.customGlbUrl);
  const useBackendMesh = useBodyStore((state) => state.useBackendMesh);
  const setUseBackendMesh = useBodyStore((state) => state.setUseBackendMesh);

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
              <span>Ghost Overlay</span>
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
              <ParametricHumanMesh measurements={displayedMeasurements} wireframe={wireframe} />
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
            <ParametricHumanMesh measurements={displayedMeasurements} wireframe={wireframe} />
            {compareSnapshot && showGhost && (
              <ParametricHumanMesh measurements={compareSnapshot.measurements} ghost />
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
