import { Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { useBodyStore } from '../store/useBodyStore';

interface StatusBannerProps {
  onRetry: () => void;
}

export function StatusBanner({ onRetry }: StatusBannerProps) {
  const backendStatus = useBodyStore((state) => state.backendStatus);
  const backendAttempt = useBodyStore((state) => state.backendAttempt);
  const backendError = useBodyStore((state) => state.backendError);

  if (backendStatus === 'idle') {
    return null;
  }

  return (
    <div className="border-b border-slate-800/70 bg-slate-900/60 px-4 py-2 sm:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs">
        {backendStatus === 'waking' && (
          <div className="flex items-center gap-2 text-amber-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>
              Waking 3D reconstruction backend (attempt {backendAttempt || 1}/4)… Live local 3D
              parametric engine is active.
            </span>
          </div>
        )}

        {backendStatus === 'online' && (
          <div className="flex items-center gap-2 text-emerald-300">
            <Cloud className="h-3.5 w-3.5" />
            <span>
              Backend 3D engine online — ready for GLB deformation &amp; ephemeral photo
              reconstruction.
            </span>
          </div>
        )}

        {backendStatus === 'offline' && (
          <div className="flex items-center gap-2 text-slate-300">
            <CloudOff className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Using live local 3D parametric engine
              {backendError ? ` (${backendError})` : ' — backend server offline'}.
            </span>
          </div>
        )}

        {backendStatus !== 'waking' && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reconnect</span>
          </button>
        )}
      </div>
    </div>
  );
}
