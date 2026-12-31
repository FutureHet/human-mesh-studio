import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MEASUREMENTS } from '../types/body';
import { useBodyStore } from './useBodyStore';

describe('useBodyStore', () => {
  beforeEach(() => {
    useBodyStore.getState().resetMeasurements();
    useBodyStore.getState().clearSnapshots();
  });

  it('updates individual measurements and clears activeSnapshotId', () => {
    useBodyStore.getState().setMeasurement('waist_cm', 76.5);
    useBodyStore.getState().setMeasurement('chest_cm', 102);

    const state = useBodyStore.getState();
    expect(state.measurements.waist_cm).toBe(76.5);
    expect(state.measurements.chest_cm).toBe(102);
    expect(state.activeSnapshotId).toBeNull();
  });

  it('saves, loads, and deletes body snapshots', () => {
    useBodyStore.getState().setMeasurement('weight_kg', 70.4);
    const saved = useBodyStore.getState().saveSnapshot('Morning Weigh-In', 'Fasted');

    expect(saved.label).toBe('Morning Weigh-In');
    expect(saved.measurements.weight_kg).toBe(70.4);
    expect(useBodyStore.getState().snapshots).toHaveLength(1);
    expect(useBodyStore.getState().activeSnapshotId).toBe(saved.id);

    useBodyStore.getState().setMeasurement('weight_kg', 78);
    expect(useBodyStore.getState().measurements.weight_kg).toBe(78);

    useBodyStore.getState().loadSnapshot(saved.id);
    expect(useBodyStore.getState().measurements.weight_kg).toBe(70.4);
    expect(useBodyStore.getState().activeSnapshotId).toBe(saved.id);

    useBodyStore.getState().deleteSnapshot(saved.id);
    expect(useBodyStore.getState().snapshots).toHaveLength(0);
    expect(useBodyStore.getState().activeSnapshotId).toBeNull();
  });

  it('resets measurements and comparison state to defaults', () => {
    useBodyStore.getState().setMeasurement('height_cm', 188);
    useBodyStore.getState().setMeasurement('hip_cm', 105);
    useBodyStore.getState().setCompareBlend(0.75);

    useBodyStore.getState().resetMeasurements();

    const state = useBodyStore.getState();
    expect(state.measurements).toEqual(DEFAULT_MEASUREMENTS);
    expect(state.compareBlend).toBe(0);
    expect(state.compareSnapshotId).toBeNull();
  });
});
