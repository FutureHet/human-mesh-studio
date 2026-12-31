import { useState } from 'react';
import { BookmarkPlus, Cpu, Loader2, RotateCcw, User } from 'lucide-react';
import { deformBodyMesh } from '../api/client';
import { useBodyStore } from '../store/useBodyStore';
import { BODY_PROFILE_PRESETS, BodyMeasurements, MeasurementZone } from '../types/body';

const RING_ZONES = new Set<string>(['chest_cm', 'waist_cm', 'hip_cm', 'arm_cm', 'thigh_cm']);

function toMeasurementZone(key: keyof BodyMeasurements): MeasurementZone | null {
  return RING_ZONES.has(key) ? (key as MeasurementZone) : null;
}

interface MeasurementFieldConfig {
  key: keyof BodyMeasurements;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const MEASUREMENT_FIELDS: ReadonlyArray<MeasurementFieldConfig> = [
  { key: 'height_cm', label: 'Height', unit: 'cm', min: 140, max: 215, step: 0.5 },
  { key: 'weight_kg', label: 'Weight', unit: 'kg', min: 40, max: 160, step: 0.5 },
  { key: 'chest_cm', label: 'Chest', unit: 'cm', min: 70, max: 145, step: 0.5 },
  { key: 'waist_cm', label: 'Waist', unit: 'cm', min: 55, max: 140, step: 0.5 },
  { key: 'hip_cm', label: 'Hips', unit: 'cm', min: 75, max: 150, step: 0.5 },
  { key: 'arm_cm', label: 'Upper Arm', unit: 'cm', min: 20, max: 55, step: 0.5 },
  { key: 'thigh_cm', label: 'Thigh', unit: 'cm', min: 38, max: 85, step: 0.5 },
];

export function MeasurementForm() {
  const measurements = useBodyStore((state) => state.measurements);
  const bodyProfile = useBodyStore((state) => state.bodyProfile);
  const setMeasurement = useBodyStore((state) => state.setMeasurement);
  const setBodyProfile = useBodyStore((state) => state.setBodyProfile);
  const setActiveHighlightZone = useBodyStore((state) => state.setActiveHighlightZone);
  const resetMeasurements = useBodyStore((state) => state.resetMeasurements);
  const saveSnapshot = useBodyStore((state) => state.saveSnapshot);
  const setCustomGlbBlob = useBodyStore((state) => state.setCustomGlbBlob);
  const setBackendStatus = useBodyStore((state) => state.setBackendStatus);

  const [isGenerating, setIsGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const heightM = measurements.height_cm / 100;
  const bmi = measurements.weight_kg / (heightM * heightM);
  const whr = measurements.waist_cm / measurements.hip_cm;
  const whtr = measurements.waist_cm / measurements.height_cm;

  const handleSaveSnapshot = () => {
    const label = `Check-In ${new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })}`;
    saveSnapshot(label);
    setFeedback({ type: 'success', message: `Saved "${label}" to your timeline.` });
  };

  const handleGenerateGlb = async () => {
    setIsGenerating(true);
    setFeedback(null);
    try {
      const blob = await deformBodyMesh({ ...measurements, body_profile: bodyProfile });
      setCustomGlbBlob(blob);
      setBackendStatus('online', null);
      setFeedback({
        type: 'success',
        message: 'Backend GLB mesh generated and loaded into the 3D viewport.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach backend server.';
      setBackendStatus('offline', message);
      setFeedback({ type: 'error', message });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Live Anthropometric Ratios */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">BMI</p>
          <p className="mt-1 text-lg font-semibold text-cyan-300">{bmi.toFixed(1)}</p>
          <p className="text-[11px] text-slate-500">kg/m²</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">WHR</p>
          <p className="mt-1 text-lg font-semibold text-indigo-300">{whr.toFixed(2)}</p>
          <p className="text-[11px] text-slate-500">Waist / Hip</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">WHtR</p>
          <p className="mt-1 text-lg font-semibold text-emerald-300">{whtr.toFixed(2)}</p>
          <p className="text-[11px] text-slate-500">Waist / Height</p>
        </div>
      </div>

      {/* Body Frame Profile Selector */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <User className="h-3.5 w-3.5 text-cyan-400" />
            <span>Body Frame Profile</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {BODY_PROFILE_PRESETS.find((p) => p.id === bodyProfile)?.description}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {BODY_PROFILE_PRESETS.map((preset) => {
            const active = bodyProfile === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setBodyProfile(preset.id)}
                className={`rounded-xl border px-2 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 shadow-sm'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders & Numeric Inputs */}
      <div className="space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
        {MEASUREMENT_FIELDS.map(({ key, label, unit, min, max, step }) => {
          const value = measurements[key];
          const zone = toMeasurementZone(key);
          return (
            <div
              key={key}
              className="space-y-1.5 rounded-lg p-1 -m-1 transition hover:bg-slate-800/35"
              onMouseEnter={() => setActiveHighlightZone(zone)}
              onMouseLeave={() => setActiveHighlightZone(null)}
              onFocus={() => setActiveHighlightZone(zone)}
              onBlur={() => setActiveHighlightZone(null)}
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`input-${key}`} className="text-xs font-medium text-slate-200">
                  {label}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id={`input-${key}`}
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed)) {
                        setMeasurement(key, Math.min(max, Math.max(min, parsed)));
                      }
                    }}
                    className="w-16 rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-right font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <span className="w-6 text-xs text-slate-400">{unit}</span>
                </div>
              </div>
              <input
                aria-label={`${label} slider`}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => setMeasurement(key, Number(e.target.value))}
                className="w-full"
              />
            </div>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Action Buttons */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleSaveSnapshot}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400"
        >
          <BookmarkPlus className="h-4 w-4" />
          <span>Save Snapshot</span>
        </button>

        <button
          type="button"
          onClick={handleGenerateGlb}
          disabled={isGenerating}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGenerating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Cpu className="h-4 w-4" />
          )}
          <span>{isGenerating ? 'Deforming GLB…' : 'Generate Backend GLB'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          resetMeasurements();
          setFeedback(null);
        }}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>Reset to Baseline Proportions</span>
      </button>
    </div>
  );
}
