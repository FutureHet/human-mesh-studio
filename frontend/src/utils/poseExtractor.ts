import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { PoseLandmarkPoint } from '../types/body';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let landmarkerPromise: Promise<PoseLandmarker | null> | null = null;

async function getPoseLandmarker(): Promise<PoseLandmarker | null> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: POSE_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          numPoses: 1,
        });
      } catch {
        try {
          const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
          return await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            numPoses: 1,
          });
        } catch {
          return null;
        }
      }
    })();
  }
  return landmarkerPromise;
}

export async function extractPoseFromImage(
  imageEl: HTMLImageElement,
): Promise<PoseLandmarkPoint[] | null> {
  try {
    const landmarker = await getPoseLandmarker();
    if (!landmarker) {
      return null;
    }
    const result = landmarker.detect(imageEl);
    if (!result.landmarks || result.landmarks.length === 0) {
      return null;
    }
    return result.landmarks[0].map((pt) => ({
      x: pt.x,
      y: pt.y,
      z: pt.z,
      visibility: pt.visibility,
    }));
  } catch {
    return null;
  }
}

const POSE_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 29],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [28, 32],
  [0, 11],
  [0, 12],
];

export function drawPoseSkeleton(
  canvas: HTMLCanvasElement,
  imageEl: HTMLImageElement,
  landmarks: PoseLandmarkPoint[],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = imageEl.naturalWidth || imageEl.width || 480;
  const height = imageEl.naturalHeight || imageEl.height || 640;

  canvas.width = width;
  canvas.height = height;

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(imageEl, 0, 0, width, height);

  if (landmarks.length === 0) return;

  // Draw bone connections
  ctx.lineWidth = Math.max(2, Math.round(width / 160));
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
  ctx.lineCap = 'round';

  for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
    const start = landmarks[startIdx];
    const end = landmarks[endIdx];
    if (!start || !end) continue;
    if ((start.visibility ?? 1) < 0.25 || (end.visibility ?? 1) < 0.25) continue;

    ctx.beginPath();
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
    ctx.stroke();
  }

  // Draw joints
  const radius = Math.max(3, Math.round(width / 110));
  for (const point of landmarks) {
    if ((point.visibility ?? 1) < 0.25) continue;
    const x = point.x * width;
    const y = point.y * height;

    ctx.beginPath();
    ctx.arc(x, y, radius + 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#34d399';
    ctx.fill();
  }
}
