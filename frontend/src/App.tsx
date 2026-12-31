import { useCallback, useEffect } from 'react';
import { wakeUpBackend } from './api/client';
import { BodyViewer3D } from './components/BodyViewer3D';
import { MeasurementForm } from './components/MeasurementForm';
import { MediaUploader } from './components/MediaUploader';
import { Navbar } from './components/Navbar';
import { ProgressTimeline } from './components/ProgressTimeline';
import { StatusBanner } from './components/StatusBanner';
import { useBodyStore } from './store/useBodyStore';

export default function App() {
  const activeTab = useBodyStore((state) => state.activeTab);
  const setBackendStatus = useBodyStore((state) => state.setBackendStatus);

  const checkBackend = useCallback(() => {
    setBackendStatus('waking', null, 1);
    void wakeUpBackend((attempt) => {
      setBackendStatus('waking', null, attempt);
    }).then((online) => {
      if (online) {
        setBackendStatus('online', null);
      } else {
        setBackendStatus('offline', 'Backend unreachable');
      }
    });
  }, [setBackendStatus]);

  useEffect(() => {
    checkBackend();
  }, [checkBackend]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Navbar />
      <StatusBanner onRetry={checkBackend} />

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12">
        {/* Left / Main 3D Viewport (~60% on desktop) */}
        <section aria-label="3D Body Viewport" className="lg:col-span-7">
          <BodyViewer3D />
        </section>

        {/* Right Control Panel (~40% on desktop) */}
        <section
          aria-label="Controls and Analytics"
          className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/40 p-4 shadow-xl sm:p-5 lg:col-span-5 lg:max-h-[calc(100vh-8.5rem)] lg:overflow-y-auto"
        >
          {activeTab === 'measure' && <MeasurementForm />}
          {activeTab === 'upload' && <MediaUploader />}
          {activeTab === 'timeline' && <ProgressTimeline />}
        </section>
      </main>
    </div>
  );
}
