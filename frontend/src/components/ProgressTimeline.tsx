import { FormEvent, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRightLeft, BookmarkPlus, Check, Flame, Trash2, TrendingDown } from 'lucide-react';
import { useBodyStore } from '../store/useBodyStore';

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDelta(diff: number, unit: string): string {
  const sign = diff > 0 ? '+' : '';
  return `${sign}${diff.toFixed(1)} ${unit}`;
}

export function ProgressTimeline() {
  const measurements = useBodyStore((state) => state.measurements);
  const snapshots = useBodyStore((state) => state.snapshots);
  const activeSnapshotId = useBodyStore((state) => state.activeSnapshotId);
  const compareSnapshotId = useBodyStore((state) => state.compareSnapshotId);
  const compareBlend = useBodyStore((state) => state.compareBlend);
  const showDiffHeatmap = useBodyStore((state) => state.showDiffHeatmap);
  const saveSnapshot = useBodyStore((state) => state.saveSnapshot);
  const deleteSnapshot = useBodyStore((state) => state.deleteSnapshot);
  const loadSnapshot = useBodyStore((state) => state.loadSnapshot);
  const setCompareSnapshot = useBodyStore((state) => state.setCompareSnapshot);
  const setCompareBlend = useBodyStore((state) => state.setCompareBlend);
  const setShowDiffHeatmap = useBodyStore((state) => state.setShowDiffHeatmap);

  const [label, setLabel] = useState('');
  const [notes, setNotes] = useState('');

  const compareSnapshot = useMemo(
    () => snapshots.find((s) => s.id === compareSnapshotId) ?? null,
    [snapshots, compareSnapshotId],
  );

  const chartData = useMemo(
    () =>
      snapshots.map((snap) => ({
        name: snap.label,
        date: formatShortDate(snap.timestamp),
        weight: snap.measurements.weight_kg,
        waist: snap.measurements.waist_cm,
        chest: snap.measurements.chest_cm,
        hips: snap.measurements.hip_cm,
      })),
    [snapshots],
  );

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    saveSnapshot(label || `Check-In ${snapshots.length + 1}`, notes);
    setLabel('');
    setNotes('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Save New Snapshot Form */}
      <form
        onSubmit={handleSave}
        className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5"
      >
        <p className="text-xs font-semibold text-slate-200">Save Current Body Snapshot</p>
        <div className="flex gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Week 8 Cut, Marathon Prep…"
            className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note (e.g. fasted morning check-in)"
          className="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />
      </form>

      {/* Before / After Comparison Scrubber */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <ArrowRightLeft className="h-3.5 w-3.5 text-cyan-400" />
            <span>Before / After 3D Morph</span>
          </div>
          {compareSnapshot && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDiffHeatmap(!showDiffHeatmap)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                  showDiffHeatmap
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="h-3 w-3" />
                <span>3D Heatmap</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareSnapshot(null)}
                className="text-[11px] font-medium text-slate-400 hover:text-rose-300"
              >
                Exit Compare
              </button>
            </div>
          )}
        </div>

        {compareSnapshot ? (
          <div className="mt-3 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Before: {compareSnapshot.label}</span>
              <span className="font-mono text-cyan-300">{Math.round(compareBlend * 100)}%</span>
              <span>After: Current</span>
            </div>
            <input
              aria-label="Before and after morph blend"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={compareBlend}
              onChange={(e) => setCompareBlend(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    label: 'weight',
                    diff: measurements.weight_kg - compareSnapshot.measurements.weight_kg,
                    unit: 'kg',
                  },
                  {
                    label: 'waist',
                    diff: measurements.waist_cm - compareSnapshot.measurements.waist_cm,
                    unit: 'cm',
                  },
                  {
                    label: 'chest',
                    diff: measurements.chest_cm - compareSnapshot.measurements.chest_cm,
                    unit: 'cm',
                  },
                  {
                    label: 'hips',
                    diff: measurements.hip_cm - compareSnapshot.measurements.hip_cm,
                    unit: 'cm',
                  },
                ] as const
              ).map((item) => (
                <span
                  key={item.label}
                  className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${
                    item.diff < 0
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : item.diff > 0
                        ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                        : 'border-slate-700 bg-slate-800/70 text-slate-400'
                  }`}
                >
                  {formatDelta(item.diff, item.unit)} {item.label}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">
            Click <span className="font-medium text-cyan-300">Compare</span> on any saved snapshot
            below to overlay a ghost wireframe and scrub smoothly between Before &amp; After.
          </p>
        )}
      </div>

      {/* Recharts Progress Trends */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
          <span>Measurement Trends</span>
        </div>
        {chartData.length >= 2 ? (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="weight"
                  name="Weight (kg)"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="waist"
                  name="Waist (cm)"
                  stroke="#34d399"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="chest"
                  name="Chest (cm)"
                  stroke="#818cf8"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="hips"
                  name="Hips (cm)"
                  stroke="#f472b6"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">
            Save at least 2 snapshots to plot multi-metric progress trends.
          </p>
        )}
      </div>

      {/* Saved Snapshots List */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-300">
          Saved Snapshots ({snapshots.length})
        </p>
        {snapshots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            No snapshots saved yet.
          </div>
        ) : (
          <div className="space-y-2">
            {[...snapshots].reverse().map((snap) => {
              const isLoaded = activeSnapshotId === snap.id;
              const isComparing = compareSnapshotId === snap.id;
              return (
                <div
                  key={snap.id}
                  className={`rounded-xl border p-3 transition ${
                    isComparing
                      ? 'border-cyan-500/40 bg-cyan-500/10'
                      : isLoaded
                        ? 'border-indigo-500/35 bg-indigo-500/10'
                        : 'border-slate-800 bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-100">{snap.label}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatShortDate(snap.timestamp)} · {snap.measurements.weight_kg} kg ·
                        Waist {snap.measurements.waist_cm} cm · Chest {snap.measurements.chest_cm}{' '}
                        cm
                      </p>
                      {snap.notes && (
                        <p className="mt-1 text-[11px] italic text-slate-400">{snap.notes}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => loadSnapshot(snap.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                          isLoaded
                            ? 'bg-indigo-500/25 text-indigo-200'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {isLoaded && <Check className="h-3 w-3" />}
                        <span>Load</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompareSnapshot(isComparing ? null : snap.id)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                          isComparing
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
                        }`}
                      >
                        {isComparing ? 'Comparing' : 'Compare'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSnapshot(snap.id)}
                        aria-label={`Delete ${snap.label}`}
                        className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
