export type BodyProfile = 'neutral' | 'athletic' | 'masculine' | 'feminine';

export type MeasurementZone = 'chest_cm' | 'waist_cm' | 'hip_cm' | 'arm_cm' | 'thigh_cm';

export interface BodyProfilePreset {
  id: BodyProfile;
  label: string;
  description: string;
}

export const BODY_PROFILE_PRESETS: ReadonlyArray<BodyProfilePreset> = [
  { id: 'neutral', label: 'Neutral', description: 'Balanced anatomical proportions' },
  { id: 'athletic', label: 'Athletic', description: 'Broader shoulders & tapered waist' },
  { id: 'masculine', label: 'Masculine', description: 'Wider upper frame & straighter hip' },
  { id: 'feminine', label: 'Feminine', description: 'Softer shoulders & fuller hip curve' },
];

export interface BodyMeasurements {
  height_cm: number;
  weight_kg: number;
  chest_cm: number;
  waist_cm: number;
  hip_cm: number;
  arm_cm: number;
  thigh_cm: number;
  body_profile?: BodyProfile;
}

export const DEFAULT_MEASUREMENTS: BodyMeasurements = {
  height_cm: 175,
  weight_kg: 72,
  chest_cm: 96,
  waist_cm: 80,
  hip_cm: 96,
  arm_cm: 32,
  thigh_cm: 55,
};

export interface BodySnapshot {
  id: string;
  timestamp: string;
  label: string;
  measurements: BodyMeasurements;
  notes?: string;
}

export interface ShapeParams {
  betas: number[];
  height_scale?: number;
  chest_scale?: number;
  waist_scale?: number;
  hip_scale?: number;
  arm_scale?: number;
  thigh_scale?: number;
}

export interface EstimatedMetrics {
  bmi: number;
  waist_to_hip_ratio: number;
  waist_to_height_ratio: number;
  estimated_body_fat_pct?: number;
  confidence?: number;
  files_processed?: number;
}

export interface ReconstructResponse {
  status: string;
  glb_base64: string;
  shape_params: ShapeParams;
  estimated_metrics: EstimatedMetrics;
  privacy_notice?: string;
}

export type BackendStatus = 'idle' | 'waking' | 'online' | 'offline';

export type ActiveTab = 'measure' | 'upload' | 'timeline';

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}
