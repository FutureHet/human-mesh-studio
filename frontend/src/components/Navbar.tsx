import { Camera, History, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import { useBodyStore } from '../store/useBodyStore';
import { ActiveTab } from '../types/body';

const TABS: ReadonlyArray<{ id: ActiveTab; label: string; icon: typeof Sliders }> = [
  { id: 'measure', label: 'Measure', icon: Sliders },
  { id: 'upload', label: 'Media Scan', icon: Camera },
  { id: 'timeline', label: 'Timeline', icon: History },
];

export function Navbar() {
  const activeTab = useBodyStore((state) => state.activeTab);
  const setActiveTab = useBodyStore((state) => state.setActiveTab);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 shadow-lg shadow-cyan-500/20">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
              Human Mesh Studio
            </h1>
            <p className="hidden text-xs text-slate-400 sm:block">
              Privacy-First 3D Parametric Body Tracker
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary sections"
          className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 shadow-inner ring-1 ring-cyan-500/30'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 md:flex">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>100% Ephemeral Media</span>
        </div>
      </div>
    </header>
  );
}
