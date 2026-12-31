import { BodyMeasurements, ReconstructResponse } from '../types/body';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:7860').replace(/\/+$/, '');

const BACKOFF_DELAYS_MS = [1000, 2000, 4000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function wakeUpBackend(onAttempt?: (attempt: number, maxAttempts: number) => void): Promise<boolean> {
  const maxAttempts = BACKOFF_DELAYS_MS.length + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    onAttempt?.(attempt, maxAttempts);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/health`, { method: 'GET' }, 8000);
      if (response.ok) {
        return true;
      }
    } catch {
      // Space may be cold-starting or offline; continue exponential backoff
    }

    if (attempt < maxAttempts) {
      await sleep(BACKOFF_DELAYS_MS[attempt - 1]);
    }
  }

  return false;
}

export async function deformBodyMesh(measurements: BodyMeasurements): Promise<Blob> {
  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${API_BASE_URL}/api/v1/deform`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(measurements),
      },
      25000,
    );
  } catch {
    const awake = await wakeUpBackend();
    if (!awake) {
      throw new Error('Backend server is unreachable. Continuing with live local 3D engine.');
    }
    response = await fetchWithTimeout(
      `${API_BASE_URL}/api/v1/deform`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(measurements),
      },
      25000,
    );
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(detail || `Failed to deform mesh (HTTP ${response.status})`);
  }

  const buffer = await response.arrayBuffer();
  return new Blob([buffer], { type: 'model/gltf-binary' });
}

export async function reconstructBody(
  measurements: BodyMeasurements,
  files: File[],
): Promise<ReconstructResponse> {
  const formData = new FormData();
  formData.append('height_cm', String(measurements.height_cm));
  formData.append('weight_kg', String(measurements.weight_kg));
  formData.append('chest_cm', String(measurements.chest_cm));
  formData.append('waist_cm', String(measurements.waist_cm));
  formData.append('hip_cm', String(measurements.hip_cm));
  formData.append('arm_cm', String(measurements.arm_cm));
  formData.append('thigh_cm', String(measurements.thigh_cm));

  for (const file of files) {
    formData.append('files', file);
  }

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/v1/reconstruct`,
    {
      method: 'POST',
      body: formData,
    },
    45000,
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(detail || `Reconstruction failed (HTTP ${response.status})`);
  }

  return (await response.json()) as ReconstructResponse;
}

export { API_BASE_URL };
