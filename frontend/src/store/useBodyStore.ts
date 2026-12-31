import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ActiveTab,
  BackendStatus,
  BodyMeasurements,
  BodyProfile,
  BodySnapshot,
  DEFAULT_MEASUREMENTS,
  EstimatedMetrics,
  MeasurementZone,
} from '../types/body';

const INITIAL_SNAPSHOTS: BodySnapshot[] = [
  {
    id: 'snap-baseline-01',
    timestamp: '2026-01-15T09:00:00.000Z',
    label: 'Jan Baseline',
    measurements: {
      height_cm: 175,
      weight_kg: 76.5,
      chest_cm: 95,
      waist_cm: 85.5,
      hip_cm: 98.5,
      arm_cm: 31.2,
      thigh_cm: 56.5,
    },
    notes: 'Starting point before strength & conditioning block.',
  },
  {
    id: 'snap-checkin-02',
    timestamp: '2026-03-01T09:00:00.000Z',
    label: 'Week 6 Check-In',
    measurements: {
      height_cm: 175,
      weight_kg: 72,
      chest_cm: 96,
      waist_cm: 80,
      hip_cm: 96,
      arm_cm: 32,
      thigh_cm: 55,
    },
    notes: 'Waist reduced by 5.5 cm with lean mass preserved.',
  },
];

function base64ToBlob(base64: string, mimeType = 'model/gltf-binary'): Blob {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface BodyStoreState {
  measurements: BodyMeasurements;
  bodyProfile: BodyProfile;
  snapshots: BodySnapshot[];
  activeSnapshotId: string | null;
  compareSnapshotId: string | null;
  compareBlend: number;
  activeTab: ActiveTab;
  showMeasurementRings: boolean;
  showDiffHeatmap: boolean;
  activeHighlightZone: MeasurementZone | null;
  customGlbUrl: string | null;
  useBackendMesh: boolean;
  backendStatus: BackendStatus;
  backendError: string | null;
  backendAttempt: number;
  lastEstimatedMetrics: EstimatedMetrics | null;

  setMeasurement: <K extends keyof BodyMeasurements>(key: K, value: BodyMeasurements[K]) => void;
  setMeasurements: (measurements: BodyMeasurements) => void;
  setBodyProfile: (profile: BodyProfile) => void;
  resetMeasurements: () => void;
  saveSnapshot: (label: string, notes?: string) => BodySnapshot;
  deleteSnapshot: (id: string) => void;
  clearSnapshots: () => void;
  loadSnapshot: (id: string) => void;
  setCompareSnapshot: (id: string | null) => void;
  setCompareBlend: (blend: number) => void;
  setActiveTab: (tab: ActiveTab) => void;
  setShowMeasurementRings: (show: boolean) => void;
  setShowDiffHeatmap: (show: boolean) => void;
  setActiveHighlightZone: (zone: MeasurementZone | null) => void;
  setCustomGlbBase64: (base64: string) => void;
  setCustomGlbBlob: (blob: Blob) => void;
  clearCustomGlb: () => void;
  setUseBackendMesh: (enabled: boolean) => void;
  setBackendStatus: (status: BackendStatus, error?: string | null, attempt?: number) => void;
  setLastEstimatedMetrics: (metrics: EstimatedMetrics | null) => void;
}

export const useBodyStore = create<BodyStoreState>()(
  persist(
    (set, get) => ({
      measurements: { ...DEFAULT_MEASUREMENTS },
      bodyProfile: 'neutral',
      snapshots: INITIAL_SNAPSHOTS,
      activeSnapshotId: 'snap-checkin-02',
      compareSnapshotId: null,
      compareBlend: 0,
      activeTab: 'measure',
      showMeasurementRings: true,
      showDiffHeatmap: true,
      activeHighlightZone: null,
      customGlbUrl: null,
      useBackendMesh: false,
      backendStatus: 'idle',
      backendError: null,
      backendAttempt: 0,
      lastEstimatedMetrics: null,

      setMeasurement: (key, value) =>
        set((state) => ({
          measurements: {
            ...state.measurements,
            [key]: value,
          },
          activeSnapshotId: null,
        })),

      setMeasurements: (measurements) =>
        set({
          measurements: { ...measurements },
          activeSnapshotId: null,
        }),

      setBodyProfile: (profile) => set({ bodyProfile: profile }),

      resetMeasurements: () =>
        set({
          measurements: { ...DEFAULT_MEASUREMENTS },
          bodyProfile: 'neutral',
          activeSnapshotId: null,
          compareSnapshotId: null,
          compareBlend: 0,
        }),

      saveSnapshot: (label, notes) => {
        const trimmedLabel = label.trim() || `Snapshot ${get().snapshots.length + 1}`;
        const snapshot: BodySnapshot = {
          id: generateId(),
          timestamp: new Date().toISOString(),
          label: trimmedLabel,
          measurements: { ...get().measurements },
          notes: notes?.trim() || undefined,
        };
        set((state) => ({
          snapshots: [...state.snapshots, snapshot],
          activeSnapshotId: snapshot.id,
        }));
        return snapshot;
      },

      deleteSnapshot: (id) =>
        set((state) => ({
          snapshots: state.snapshots.filter((s) => s.id !== id),
          activeSnapshotId: state.activeSnapshotId === id ? null : state.activeSnapshotId,
          compareSnapshotId: state.compareSnapshotId === id ? null : state.compareSnapshotId,
          compareBlend: state.compareSnapshotId === id ? 0 : state.compareBlend,
        })),

      clearSnapshots: () =>
        set({
          snapshots: [],
          activeSnapshotId: null,
          compareSnapshotId: null,
          compareBlend: 0,
        }),

      loadSnapshot: (id) => {
        const found = get().snapshots.find((s) => s.id === id);
        if (!found) return;
        set({
          measurements: { ...found.measurements },
          activeSnapshotId: found.id,
        });
      },

      setCompareSnapshot: (id) =>
        set((state) => ({
          compareSnapshotId: id,
          compareBlend: id ? state.compareBlend : 0,
        })),

      setCompareBlend: (blend) =>
        set({
          compareBlend: Math.min(1, Math.max(0, blend)),
        }),

      setActiveTab: (tab) => set({ activeTab: tab }),

      setShowMeasurementRings: (show) => set({ showMeasurementRings: show }),

      setShowDiffHeatmap: (show) => set({ showDiffHeatmap: show }),

      setActiveHighlightZone: (zone) => set({ activeHighlightZone: zone }),

      setCustomGlbBase64: (base64) => {
        const blob = base64ToBlob(base64);
        get().setCustomGlbBlob(blob);
      },

      setCustomGlbBlob: (blob) => {
        const prev = get().customGlbUrl;
        if (prev && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(prev);
        }
        const nextUrl = URL.createObjectURL(blob);
        set({
          customGlbUrl: nextUrl,
          useBackendMesh: true,
        });
      },

      clearCustomGlb: () => {
        const prev = get().customGlbUrl;
        if (prev && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(prev);
        }
        set({
          customGlbUrl: null,
          useBackendMesh: false,
        });
      },

      setUseBackendMesh: (enabled) => set({ useBackendMesh: enabled }),

      setBackendStatus: (status, error = null, attempt) =>
        set((state) => ({
          backendStatus: status,
          backendError: error,
          backendAttempt: attempt !== undefined ? attempt : state.backendAttempt,
        })),

      setLastEstimatedMetrics: (metrics) => set({ lastEstimatedMetrics: metrics }),
    }),
    {
      name: 'human-mesh-studio-storage',
      partialize: (state) => ({
        measurements: state.measurements,
        bodyProfile: state.bodyProfile,
        snapshots: state.snapshots,
        activeSnapshotId: state.activeSnapshotId,
        compareSnapshotId: state.compareSnapshotId,
        compareBlend: state.compareBlend,
        activeTab: state.activeTab,
        showMeasurementRings: state.showMeasurementRings,
        showDiffHeatmap: state.showDiffHeatmap,
      }),
    },
  ),
);
