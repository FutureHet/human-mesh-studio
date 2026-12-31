import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { reconstructBody } from '../api/client';
import { useBodyStore } from '../store/useBodyStore';
import { drawPoseSkeleton, extractPoseFromImage } from '../utils/poseExtractor';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mov', '.webm'];

interface UploadedItem {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  poseStatus: 'idle' | 'analyzing' | 'detected' | 'unavailable';
  landmarkCount: number;
}

function isAllowedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function MediaUploader() {
  const measurements = useBodyStore((state) => state.measurements);
  const setCustomGlbBase64 = useBodyStore((state) => state.setCustomGlbBase64);
  const setBackendStatus = useBodyStore((state) => state.setBackendStatus);
  const lastEstimatedMetrics = useBodyStore((state) => state.lastEstimatedMetrics);
  const setLastEstimatedMetrics = useBodyStore((state) => state.setLastEstimatedMetrics);

  const [items, setItems] = useState<UploadedItem[]>([]);
  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isReconstructing, setIsReconstructing] = useState(false);
  const [reconstructFeedback, setReconstructFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const itemsRef = useRef<UploadedItem[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const analyzeImagePose = (item: UploadedItem) => {
    if (item.isVideo) return;

    setItems((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, poseStatus: 'analyzing' } : entry)),
    );

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      const landmarks = await extractPoseFromImage(img);
      if (landmarks && landmarks.length > 0) {
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, poseStatus: 'detected', landmarkCount: landmarks.length }
              : entry,
          ),
        );
        if (canvasRef.current) {
          drawPoseSkeleton(canvasRef.current, img, landmarks);
        }
      } else {
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id ? { ...entry, poseStatus: 'unavailable', landmarkCount: 0 } : entry,
          ),
        );
        if (canvasRef.current) {
          drawPoseSkeleton(canvasRef.current, img, []);
        }
      }
    };
    img.onerror = () => {
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, poseStatus: 'unavailable', landmarkCount: 0 } : entry,
        ),
      );
    };
    img.src = item.previewUrl;
  };

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);
    setReconstructFeedback(null);

    const accepted: UploadedItem[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach((file) => {
      if (!isAllowedFile(file)) {
        errors.push(`${file.name}: unsupported format.`);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(`${file.name}: exceeds 5 MB limit.`);
        return;
      }

      const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name);
      const previewUrl = URL.createObjectURL(file);
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        isVideo,
        poseStatus: 'idle',
        landmarkCount: 0,
      });
    });

    if (errors.length > 0) {
      setValidationError(errors.join(' '));
    }

    if (accepted.length > 0) {
      setItems((prev) => [...prev, ...accepted]);
      const firstImage = accepted.find((a) => !a.isVideo);
      if (firstImage) {
        setSelectedPreviewId(firstImage.id);
        setTimeout(() => analyzeImagePose(firstImage), 50);
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const remaining = prev.filter((item) => item.id !== id);
      if (selectedPreviewId === id) {
        const nextImg = remaining.find((r) => !r.isVideo) ?? null;
        setSelectedPreviewId(nextImg ? nextImg.id : null);
        if (nextImg) {
          setTimeout(() => analyzeImagePose(nextImg), 50);
        }
      }
      return remaining;
    });
  };

  const handleSelectItem = (item: UploadedItem) => {
    if (item.isVideo) return;
    setSelectedPreviewId(item.id);
    setTimeout(() => analyzeImagePose(item), 30);
  };

  const handleReconstruct = async () => {
    if (items.length === 0) {
      setValidationError('Please attach at least one photo or short 360° video first.');
      return;
    }

    setIsReconstructing(true);
    setReconstructFeedback(null);
    setValidationError(null);

    try {
      const files = items.map((item) => item.file);
      const result = await reconstructBody(measurements, files);
      setBackendStatus('online', null);
      if (result.glb_base64) {
        setCustomGlbBase64(result.glb_base64);
      }
      if (result.estimated_metrics) {
        setLastEstimatedMetrics(result.estimated_metrics);
      }
      setReconstructFeedback({
        type: 'success',
        message:
          result.privacy_notice ||
          '3D mesh reconstructed & loaded. Source media was immediately purged from memory.',
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Reconstruction failed. Ensure the backend server is online.';
      setReconstructFeedback({ type: 'error', message });
    } finally {
      setIsReconstructing(false);
    }
  };

  const selectedImageItem = items.find((item) => item.id === selectedPreviewId && !item.isVideo);

  return (
    <div className="flex flex-col gap-4">
      {/* Privacy Guarantee Banner */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-200">
              Zero-Retention Ephemeral Processing
            </p>
            <p className="text-xs leading-relaxed text-emerald-100/80">
              Pose landmark detection runs locally in your browser via WebAssembly. When you run
              server-side 3D reconstruction, images/video are processed strictly in-memory and
              deleted immediately after returning shape parameters—never stored to disk or database.
            </p>
          </div>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
          isDragging
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-slate-700 bg-slate-900/50 hover:border-cyan-500/50 hover:bg-slate-900/80'
        }`}
      >
        <UploadCloud className="h-8 w-8 text-cyan-400" />
        <p className="mt-2 text-xs font-semibold text-slate-200">
          Drop front / side / back photos or a short 360° video
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          JPG, PNG, WebP, MP4, MOV, WebM · Max 5 MB per file
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ALLOWED_EXTENSIONS.join(',')}
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {validationError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Client-Side MediaPipe Pose Skeleton Preview */}
      {selectedImageItem && (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-xs">
            <span className="font-medium text-slate-200">
              Client-Side Pose Skeleton ({selectedImageItem.file.name})
            </span>
            <span className="text-[11px] text-cyan-300">
              {selectedImageItem.poseStatus === 'analyzing' && 'Detecting landmarks…'}
              {selectedImageItem.poseStatus === 'detected' &&
                `${selectedImageItem.landmarkCount} landmarks detected`}
              {selectedImageItem.poseStatus === 'unavailable' && 'Preview ready (offline mode)'}
            </span>
          </div>
          <div className="flex max-h-64 items-center justify-center bg-slate-950 p-2">
            <canvas
              ref={canvasRef}
              className="max-h-60 w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}

      {/* Uploaded Files Queue */}
      {items.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-400">
            Attached Media ({items.length})
          </p>
          <div className="space-y-1.5">
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                  selectedPreviewId === item.id
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {item.isVideo ? (
                    <Film className="h-4 w-4 shrink-0 text-indigo-400" />
                  ) : (
                    <ImageIcon className="h-4 w-4 shrink-0 text-cyan-400" />
                  )}
                  <span className="truncate font-medium text-slate-200">{item.file.name}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove ${item.file.name}`}
                  className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reconstruct Action */}
      <button
        type="button"
        onClick={handleReconstruct}
        disabled={isReconstructing || items.length === 0}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isReconstructing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        <span>{isReconstructing ? 'Running 3D Reconstruction…' : 'Run 3D Reconstruction'}</span>
      </button>

      {reconstructFeedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            reconstructFeedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          {reconstructFeedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{reconstructFeedback.message}</span>
        </div>
      )}

      {/* Returned Estimated Metrics */}
      {lastEstimatedMetrics && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
          <p className="text-xs font-semibold text-slate-200">Last Reconstruction Metrics</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-950/80 p-2">
              <p className="text-[10px] uppercase text-slate-400">BMI</p>
              <p className="text-sm font-semibold text-cyan-300">
                {lastEstimatedMetrics.bmi.toFixed(1)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-950/80 p-2">
              <p className="text-[10px] uppercase text-slate-400">WHR</p>
              <p className="text-sm font-semibold text-indigo-300">
                {lastEstimatedMetrics.waist_to_hip_ratio.toFixed(2)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-950/80 p-2">
              <p className="text-[10px] uppercase text-slate-400">WHtR</p>
              <p className="text-sm font-semibold text-emerald-300">
                {lastEstimatedMetrics.waist_to_height_ratio.toFixed(2)}
              </p>
            </div>
          </div>
          {lastEstimatedMetrics.estimated_body_fat_pct !== undefined && (
            <p className="mt-2 text-[11px] text-slate-400">
              Estimated body fat:{' '}
              <span className="font-semibold text-slate-200">
                {lastEstimatedMetrics.estimated_body_fat_pct.toFixed(1)}%
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
