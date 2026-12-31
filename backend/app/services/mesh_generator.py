"""Procedural parametric 3D humanoid mesh generator and GLB exporter."""

from __future__ import annotations

import math

import numpy as np
import trimesh

from app.schemas import MeasurementsInput, ShapeParams

# Baseline anthropometric reference values (matches MeasurementsInput defaults)
_REF_HEIGHT_CM = 175.0
_REF_WEIGHT_KG = 72.0
_REF_CHEST_CM = 96.0
_REF_WAIST_CM = 80.0
_REF_HIP_CM = 96.0
_REF_ARM_CM = 32.0
_REF_THIGH_CM = 55.0
_REF_BMI = _REF_WEIGHT_KG / ((_REF_HEIGHT_CM / 100.0) ** 2)

# Profile-specific anatomical proportion modifiers:
# (shoulder_mult, chest_depth_bias, hip_width_mult, waist_taper_mult)
_PROFILE_MODIFIERS: dict[str, tuple[float, float, float, float]] = {
    "neutral": (1.16, 0.00, 1.00, 1.00),
    "athletic": (1.24, 0.03, 0.98, 0.96),
    "masculine": (1.27, 0.02, 0.95, 1.01),
    "feminine": (1.07, 0.04, 1.06, 0.93),
}


def compute_shape_params(measurements: MeasurementsInput) -> ShapeParams:
    """Compute normalized parametric deformation weights from raw measurements."""
    height_m = measurements.height_cm / 100.0
    bmi = measurements.weight_kg / (height_m * height_m)
    return ShapeParams(
        height_scale=round(measurements.height_cm / _REF_HEIGHT_CM, 4),
        chest_scale=round(measurements.chest_cm / _REF_CHEST_CM, 4),
        waist_scale=round(measurements.waist_cm / _REF_WAIST_CM, 4),
        hip_scale=round(measurements.hip_cm / _REF_HIP_CM, 4),
        arm_scale=round(measurements.arm_cm / _REF_ARM_CM, 4),
        thigh_scale=round(measurements.thigh_cm / _REF_THIGH_CM, 4),
        bmi_factor=round(bmi / _REF_BMI, 4),
    )


def _ellipse_semi_axes(circumference_m: float, depth_ratio: float) -> tuple[float, float]:
    """Solve semi-axes (rx, rz) of an ellipse given circumference and k = rz / rx."""
    k = max(0.35, min(1.5, depth_ratio))
    ramanujan = 3.0 * (1.0 + k) - math.sqrt((3.0 + k) * (1.0 + 3.0 * k))
    rx = circumference_m / (math.pi * ramanujan)
    rz = rx * k
    return rx, rz


def _create_lofted_part(
    centers: list[tuple[float, float, float]],
    radii_u: list[float],
    radii_v: list[float],
    radial_segments: int = 28,
    tilt_z_angles: list[float] | None = None,
) -> trimesh.Trimesh:
    """Create a closed, watertight lofted mesh from elliptical cross-sections."""
    n_rings = len(centers)
    angles = np.linspace(0.0, 2.0 * np.pi, radial_segments, endpoint=False)
    cos_a = np.cos(angles)
    sin_a = np.sin(angles)

    if tilt_z_angles is None:
        tilt_z_angles = [0.0] * n_rings

    vertices_list: list[np.ndarray] = []
    for idx in range(n_rings):
        cx, cy, cz = centers[idx]
        ru = radii_u[idx]
        rv = radii_v[idx]
        tilt = tilt_z_angles[idx]

        # Local cross-section basis rotated around Z-axis (for angled limbs)
        ux = math.cos(tilt)
        uy = math.sin(tilt)

        ring = np.empty((radial_segments, 3), dtype=np.float64)
        ring[:, 0] = cx + ux * (ru * cos_a)
        ring[:, 1] = cy + uy * (ru * cos_a)
        ring[:, 2] = cz + rv * sin_a
        vertices_list.append(ring)

    bottom_cap_idx = n_rings * radial_segments
    top_cap_idx = bottom_cap_idx + 1
    cap_verts = np.array([centers[0], centers[-1]], dtype=np.float64)
    vertices = np.vstack(vertices_list + [cap_verts])

    faces: list[tuple[int, int, int]] = []
    for ring_idx in range(n_rings - 1):
        base0 = ring_idx * radial_segments
        base1 = (ring_idx + 1) * radial_segments
        for seg in range(radial_segments):
            nxt = (seg + 1) % radial_segments
            v00 = base0 + seg
            v01 = base0 + nxt
            v10 = base1 + seg
            v11 = base1 + nxt
            faces.append((v00, v10, v11))
            faces.append((v00, v11, v01))

    # Bottom cap
    for seg in range(radial_segments):
        nxt = (seg + 1) % radial_segments
        faces.append((bottom_cap_idx, seg, nxt))

    # Top cap
    top_base = (n_rings - 1) * radial_segments
    for seg in range(radial_segments):
        nxt = (seg + 1) % radial_segments
        faces.append((top_cap_idx, top_base + nxt, top_base + seg))

    mesh = trimesh.Trimesh(vertices=vertices, faces=np.array(faces, dtype=np.int64), process=True)
    if mesh.volume < 0:
        mesh.invert()
    mesh.fix_normals()
    return mesh


def _build_torso(
    height_m: float,
    chest_rx: float,
    chest_rz: float,
    waist_rx: float,
    waist_rz: float,
    hip_rx: float,
    hip_rz: float,
    softness: float,
    body_profile: str = "neutral",
) -> tuple[trimesh.Trimesh, float]:
    """Build smooth lofted pelvis, torso, shoulders, and neck."""
    shoulder_mult, _, hip_mult, waist_mult = _PROFILE_MODIFIERS.get(
        body_profile, _PROFILE_MODIFIERS["neutral"]
    )
    adj_hip_rx = hip_rx * hip_mult
    adj_waist_rx = waist_rx * waist_mult
    shoulder_rx = max(chest_rx * shoulder_mult, adj_waist_rx * 1.24)
    shoulder_rz = chest_rz * 0.86
    neck_rx = 0.032 * height_m * (0.85 + 0.15 * softness)
    neck_rz = 0.033 * height_m * (0.85 + 0.15 * softness)

    profile = [
        # (y_frac, z_offset_m, rx, rz)
        (0.452, -0.005, adj_hip_rx * 0.56, hip_rz * 0.62),
        (0.482, -0.010, adj_hip_rx * 0.94, hip_rz * 0.96),
        (0.518, -0.014, adj_hip_rx * 1.00, hip_rz * 1.02),
        (
            0.560,
            -0.006,
            (adj_hip_rx * 0.55 + adj_waist_rx * 0.45),
            (hip_rz * 0.55 + waist_rz * 0.45),
        ),
        (0.615, 0.004, adj_waist_rx * 1.00, waist_rz * 1.00),
        (
            0.675,
            0.008,
            (adj_waist_rx * 0.35 + chest_rx * 0.65),
            (waist_rz * 0.35 + chest_rz * 0.65),
        ),
        (0.735, 0.012, chest_rx * 1.00, chest_rz * 1.02),
        (0.782, 0.006, shoulder_rx * 0.96, chest_rz * 0.94),
        (0.812, -0.002, shoulder_rx * 1.00, shoulder_rz),
        (0.834, -0.004, shoulder_rx * 0.62, shoulder_rz * 0.72),
        (0.852, -0.002, neck_rx * 1.12, neck_rz * 1.08),
        (0.878, 0.000, neck_rx * 0.96, neck_rz * 0.98),
        (0.905, 0.002, neck_rx * 1.02, neck_rz * 1.02),
    ]

    centers = [(0.0, y_f * height_m, z_off) for y_f, z_off, _, _ in profile]
    radii_u = [rx for _, _, rx, _ in profile]
    radii_v = [rz for _, _, _, rz in profile]
    torso = _create_lofted_part(centers, radii_u, radii_v, radial_segments=32)
    return torso, shoulder_rx


def _build_head(height_m: float, softness: float) -> trimesh.Trimesh:
    """Build an anatomically proportioned ellipsoid head."""
    head = trimesh.creation.icosphere(subdivisions=3, radius=1.0)
    rx = 0.044 * height_m * (0.94 + 0.06 * softness)
    ry = 0.061 * height_m
    rz = 0.052 * height_m * (0.94 + 0.06 * softness)

    verts = head.vertices.copy()
    # Gently taper the lower jaw for a natural silhouette
    jaw_mask = verts[:, 1] < 0.0
    taper = 1.0 + 0.22 * verts[jaw_mask, 1]
    verts[jaw_mask, 0] *= taper
    verts[jaw_mask, 2] *= 0.92 + 0.14 * (1.0 + verts[jaw_mask, 1])

    verts[:, 0] *= rx
    verts[:, 1] *= ry
    verts[:, 2] *= rz
    verts[:, 1] += 0.939 * height_m
    verts[:, 2] += 0.008 * height_m

    head_mesh = trimesh.Trimesh(vertices=verts, faces=head.faces, process=True)
    if head_mesh.volume < 0:
        head_mesh.invert()
    head_mesh.fix_normals()
    return head_mesh


def _build_arm(
    side: float,
    height_m: float,
    shoulder_rx: float,
    arm_r: float,
) -> trimesh.Trimesh:
    """Build a smooth lofted arm (upper arm, forearm, and hand) in an A-pose."""
    shoulder_x = side * (shoulder_rx * 0.86)
    shoulder_y = 0.798 * height_m
    abduction = math.radians(17.0)  # Slight A-pose away from torso
    tilt = side * (-abduction)

    # Distance along arm axis from shoulder to fingertips (~0.415 * height_m)
    arm_len = 0.415 * height_m
    sections = [
        # (frac_along_arm, z_off, ru, rv)
        (0.00, -0.006, arm_r * 1.12, arm_r * 1.14),
        (0.08, -0.005, arm_r * 1.08, arm_r * 1.10),
        (0.24, -0.004, arm_r * 1.00, arm_r * 1.02),
        (0.44, -0.008, arm_r * 0.84, arm_r * 0.86),  # Elbow
        (0.60, -0.002, arm_r * 0.82, arm_r * 0.80),  # Upper forearm
        (0.79, 0.006, arm_r * 0.58, arm_r * 0.52),   # Wrist
        (0.87, 0.010, arm_r * 0.72, arm_r * 0.34),   # Palm
        (0.95, 0.012, arm_r * 0.62, arm_r * 0.24),   # Fingers
        (1.00, 0.013, arm_r * 0.28, arm_r * 0.14),   # Fingertips
    ]

    centers: list[tuple[float, float, float]] = []
    radii_u: list[float] = []
    radii_v: list[float] = []
    tilts: list[float] = []

    for frac, z_off, ru, rv in sections:
        dist = frac * arm_len
        cx = shoulder_x + side * (math.sin(abduction) * dist)
        cy = shoulder_y - math.cos(abduction) * dist
        centers.append((cx, cy, z_off))
        radii_u.append(ru)
        radii_v.append(rv)
        tilts.append(tilt)

    return _create_lofted_part(
        centers,
        radii_u,
        radii_v,
        radial_segments=22,
        tilt_z_angles=tilts,
    )


def _build_leg(
    side: float,
    height_m: float,
    hip_rx: float,
    thigh_r: float,
) -> tuple[trimesh.Trimesh, trimesh.Trimesh]:
    """Build a smooth lofted leg (thigh, knee, calf, ankle) and foot resting on y=0."""
    hip_x = side * max(hip_rx * 0.48, thigh_r * 1.08)
    ankle_x = side * max(hip_rx * 0.44, 0.055 * height_m)

    sections = [
        # (y_frac, x_lerp, z_off, ru, rv)
        (0.505, 0.00, -0.005, thigh_r * 1.05, thigh_r * 1.06),
        (0.450, 0.15, -0.002, thigh_r * 1.02, thigh_r * 1.03),
        (0.375, 0.35, 0.002, thigh_r * 0.91, thigh_r * 0.92),
        (0.285, 0.60, 0.005, thigh_r * 0.69, thigh_r * 0.72),   # Knee
        (0.205, 0.78, -0.008, thigh_r * 0.70, thigh_r * 0.73),  # Calf peak
        (0.115, 0.92, -0.006, thigh_r * 0.49, thigh_r * 0.51),
        (0.048, 1.00, -0.004, thigh_r * 0.44, thigh_r * 0.47),  # Ankle
        (0.015, 1.00, 0.000, thigh_r * 0.42, thigh_r * 0.45),
    ]

    centers: list[tuple[float, float, float]] = []
    radii_u: list[float] = []
    radii_v: list[float] = []
    for y_f, x_t, z_off, ru, rv in sections:
        cx = hip_x * (1.0 - x_t) + ankle_x * x_t
        centers.append((cx, y_f * height_m, z_off))
        radii_u.append(ru)
        radii_v.append(rv)

    leg = _create_lofted_part(centers, radii_u, radii_v, radial_segments=24)

    # Foot oriented along +Z, resting cleanly on y = 0
    foot_len = 0.145 * height_m
    foot_w = max(0.025 * height_m, thigh_r * 0.48)
    foot_h = 0.026 * height_m
    foot_box = trimesh.creation.icosphere(subdivisions=2, radius=1.0)
    f_verts = foot_box.vertices.copy()
    f_verts[:, 0] *= foot_w
    f_verts[:, 1] *= foot_h
    f_verts[:, 2] *= foot_len * 0.5
    # Flatten sole so feet rest flush at y = 0
    f_verts[:, 1] = np.maximum(f_verts[:, 1], -foot_h * 0.75)
    f_verts[:, 0] += ankle_x
    f_verts[:, 1] += foot_h * 0.75
    f_verts[:, 2] += foot_len * 0.25

    foot = trimesh.Trimesh(vertices=f_verts, faces=foot_box.faces, process=True)
    if foot.volume < 0:
        foot.invert()
    foot.fix_normals()
    return leg, foot


def generate_body_glb(measurements: MeasurementsInput) -> tuple[bytes, ShapeParams, int, int]:
    """Generate a parametric 3D humanoid mesh and return in-memory GLB bytes."""
    shape_params = compute_shape_params(measurements)
    height_m = measurements.height_cm / 100.0
    softness = max(0.75, min(1.45, shape_params.bmi_factor))

    _, chest_depth_bias, _, _ = _PROFILE_MODIFIERS.get(
        measurements.body_profile, _PROFILE_MODIFIERS["neutral"]
    )

    # Depth-to-width ratios scale slightly with BMI and body profile for realistic volume
    chest_rx, chest_rz = _ellipse_semi_axes(
        measurements.chest_cm / 100.0, 0.72 + chest_depth_bias + 0.06 * (softness - 1.0)
    )
    waist_rx, waist_rz = _ellipse_semi_axes(
        measurements.waist_cm / 100.0, 0.76 + 0.08 * (softness - 1.0)
    )
    hip_rx, hip_rz = _ellipse_semi_axes(
        measurements.hip_cm / 100.0, 0.74 + 0.06 * (softness - 1.0)
    )
    arm_r = (measurements.arm_cm / 100.0) / (2.0 * math.pi)
    thigh_r = (measurements.thigh_cm / 100.0) / (2.0 * math.pi)

    torso, shoulder_rx = _build_torso(
        height_m=height_m,
        chest_rx=chest_rx,
        chest_rz=chest_rz,
        waist_rx=waist_rx,
        waist_rz=waist_rz,
        hip_rx=hip_rx,
        hip_rz=hip_rz,
        softness=softness,
        body_profile=measurements.body_profile,
    )
    head = _build_head(height_m=height_m, softness=softness)
    left_arm = _build_arm(side=-1.0, height_m=height_m, shoulder_rx=shoulder_rx, arm_r=arm_r)
    right_arm = _build_arm(side=1.0, height_m=height_m, shoulder_rx=shoulder_rx, arm_r=arm_r)
    left_leg, left_foot = _build_leg(side=-1.0, height_m=height_m, hip_rx=hip_rx, thigh_r=thigh_r)
    right_leg, right_foot = _build_leg(side=1.0, height_m=height_m, hip_rx=hip_rx, thigh_r=thigh_r)

    combined: trimesh.Trimesh = trimesh.util.concatenate(
        [torso, head, left_arm, right_arm, left_leg, left_foot, right_leg, right_foot]
    )

    # Shift so the lowest point rests cleanly on y = 0
    min_y = float(combined.bounds[0][1])
    if abs(min_y) > 1e-6:
        combined.apply_translation([0.0, -min_y, 0.0])

    material = trimesh.visual.material.PBRMaterial(
        name="StudioNeutralClay",
        baseColorFactor=[0.78, 0.76, 0.73, 1.0],
        metallicFactor=0.05,
        roughnessFactor=0.58,
    )
    combined.visual = trimesh.visual.TextureVisuals(material=material)

    vertex_count = int(len(combined.vertices))
    face_count = int(len(combined.faces))
    glb_bytes = combined.export(file_type="glb")
    if not isinstance(glb_bytes, (bytes, bytearray)):
        glb_bytes = bytes(glb_bytes)

    return bytes(glb_bytes), shape_params, vertex_count, face_count
