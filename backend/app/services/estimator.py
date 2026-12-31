"""Ephemeral visual silhouette feature extraction and measurement reconciliation."""

from __future__ import annotations

import io
import os
import tempfile

import cv2
import numpy as np
from PIL import Image

from app.schemas import EstimatedMetrics, MeasurementsInput


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _analyze_frame_bgr(frame: np.ndarray) -> dict[str, float] | None:
    """Extract foreground silhouette width ratios from a single BGR image array."""
    if frame is None or frame.size == 0:
        return None

    height, width = frame.shape[:2]
    if height < 16 or width < 16:
        return None

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)

    # Determine whether background (border pixels) is brighter or darker than subject
    border = np.concatenate(
        [blurred[0, :], blurred[-1, :], blurred[:, 0], blurred[:, -1]]
    )
    bg_median = float(np.median(border))
    center_median = float(
        np.median(blurred[height // 4 : (3 * height) // 4, width // 4 : (3 * width) // 4])
    )
    thresh_flag = (
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
        if bg_median >= center_median
        else cv2.THRESH_BINARY + cv2.THRESH_OTSU
    )
    _, binary = cv2.threshold(blurred, 0, 255, thresh_flag)

    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    largest = max(contours, key=cv2.contourArea)
    area = float(cv2.contourArea(largest))
    img_area = float(height * width)
    if area < img_area * 0.02:
        return None

    x, y, bw, bh = cv2.boundingRect(largest)
    if bh < 12 or bw < 6:
        return None

    mask = np.zeros_like(binary)
    cv2.drawContours(mask, [largest], -1, 255, thickness=cv2.FILLED)

    def _slice_width(frac_from_top: float) -> float:
        row = int(_clamp(y + bh * frac_from_top, y, y + bh - 1))
        xs = np.where(mask[row, x : x + bw] > 0)[0]
        if xs.size == 0:
            return float(bw) * 0.5
        return float(xs[-1] - xs[0] + 1)

    chest_w = _slice_width(0.24)
    waist_w = _slice_width(0.42)
    hip_w = _slice_width(0.54)

    if hip_w <= 1.0:
        return None

    waist_to_hip = _clamp(waist_w / hip_w, 0.55, 1.35)
    chest_to_hip = _clamp(chest_w / hip_w, 0.65, 1.50)

    # Confidence reflects clean foreground coverage and plausible human aspect ratio
    fill_ratio = area / float(bw * bh)
    aspect_ratio = bw / float(bh)
    aspect_score = 1.0 - min(1.0, abs(aspect_ratio - 0.36) / 0.65)
    fill_score = _clamp(fill_ratio / 0.65, 0.2, 1.0)
    confidence = _clamp(0.45 * fill_score + 0.55 * aspect_score, 0.15, 0.95)

    return {
        "waist_to_hip": waist_to_hip,
        "chest_to_hip": chest_to_hip,
        "confidence": confidence,
    }


def extract_silhouette_from_image_bytes(data: bytes) -> dict[str, float] | None:
    """Decode image bytes strictly in memory and extract silhouette ratios."""
    arr = np.frombuffer(data, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        try:
            with Image.open(io.BytesIO(data)) as pil_img:
                rgb = np.array(pil_img.convert("RGB"))
                frame = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        except Exception:
            return None
    return _analyze_frame_bgr(frame)


def extract_silhouette_from_video_bytes(data: bytes, suffix: str) -> dict[str, float] | None:
    """Extract a middle frame from short video bytes using an ephemeral temp directory."""
    safe_suffix = suffix if suffix.startswith(".") else f".{suffix}"
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = os.path.join(tmpdir, f"ephemeral_input{safe_suffix}")
        with open(tmp_path, "wb") as handle:
            handle.write(data)

        cap = cv2.VideoCapture(tmp_path)
        try:
            if not cap.isOpened():
                return None
            frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            if frame_count > 1:
                cap.set(cv2.CAP_PROP_POS_FRAMES, frame_count // 2)
            ok, frame = cap.read()
            if not ok or frame is None:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, frame = cap.read()
            if not ok or frame is None:
                return None
            return _analyze_frame_bgr(frame)
        finally:
            cap.release()


def reconcile_and_estimate(
    measurements: MeasurementsInput,
    media_items: list[tuple[bytes, str, bool]],
) -> EstimatedMetrics:
    """Reconcile visual silhouette cues with user tape measurements and compute metrics."""
    extracted: list[dict[str, float]] = []
    for raw_bytes, ext, is_video in media_items:
        result = (
            extract_silhouette_from_video_bytes(raw_bytes, ext)
            if is_video
            else extract_silhouette_from_image_bytes(raw_bytes)
        )
        if result is not None:
            extracted.append(result)

    reconciled_chest = measurements.chest_cm
    reconciled_waist = measurements.waist_cm
    silhouette_confidence = 0.0

    if extracted:
        avg_whr = float(np.mean([item["waist_to_hip"] for item in extracted]))
        avg_chr = float(np.mean([item["chest_to_hip"] for item in extracted]))
        silhouette_confidence = round(
            float(np.mean([item["confidence"] for item in extracted])), 4
        )

        # Heavily weight user-entered tape measurements (90% user, 10% visual refinement,
        # capped at +/- 5% of user value) so manual measurements stay authoritative.
        visual_waist = measurements.hip_cm * avg_whr
        visual_chest = measurements.hip_cm * avg_chr

        blended_waist = 0.90 * measurements.waist_cm + 0.10 * visual_waist
        blended_chest = 0.90 * measurements.chest_cm + 0.10 * visual_chest

        reconciled_waist = round(
            _clamp(
                blended_waist,
                max(45.0, measurements.waist_cm * 0.95),
                min(160.0, measurements.waist_cm * 1.05),
            ),
            2,
        )
        reconciled_chest = round(
            _clamp(
                blended_chest,
                max(60.0, measurements.chest_cm * 0.95),
                min(160.0, measurements.chest_cm * 1.05),
            ),
            2,
        )

    reconciled = MeasurementsInput(
        height_cm=measurements.height_cm,
        weight_kg=measurements.weight_kg,
        chest_cm=reconciled_chest,
        waist_cm=reconciled_waist,
        hip_cm=measurements.hip_cm,
        arm_cm=measurements.arm_cm,
        thigh_cm=measurements.thigh_cm,
    )

    height_m = reconciled.height_cm / 100.0
    bmi = reconciled.weight_kg / (height_m * height_m)
    whr = reconciled.waist_cm / reconciled.hip_cm
    whtr = reconciled.waist_cm / reconciled.height_cm

    # Deurenberg-inspired body fat estimate blended with waist-to-height ratio cue
    deurenberg_est = 1.20 * bmi + 0.23 * 30.0 - 10.8 * 0.5 - 5.4
    whtr_est = 64.0 - 20.0 * (reconciled.height_cm / reconciled.waist_cm)
    estimated_bf = _clamp(0.55 * deurenberg_est + 0.45 * whtr_est, 4.0, 60.0)

    return EstimatedMetrics(
        bmi=round(bmi, 2),
        waist_to_hip_ratio=round(whr, 3),
        waist_to_height_ratio=round(whtr, 3),
        estimated_body_fat_pct=round(estimated_bf, 1),
        reconciled_measurements=reconciled,
        media_files_processed=len(media_items),
        silhouette_confidence=silhouette_confidence,
    )
