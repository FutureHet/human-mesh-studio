"""Pydantic v2 request and response schemas."""

from typing import Literal

from pydantic import BaseModel, Field

BodyProfile = Literal["neutral", "athletic", "masculine", "feminine"]


class MeasurementsInput(BaseModel):
    """Anthropometric body measurements in metric units."""

    height_cm: float = Field(default=175.0, ge=120.0, le=230.0)
    weight_kg: float = Field(default=72.0, ge=30.0, le=250.0)
    chest_cm: float = Field(default=96.0, ge=60.0, le=160.0)
    waist_cm: float = Field(default=80.0, ge=45.0, le=160.0)
    hip_cm: float = Field(default=96.0, ge=60.0, le=170.0)
    arm_cm: float = Field(default=32.0, ge=18.0, le=65.0)
    thigh_cm: float = Field(default=55.0, ge=30.0, le=95.0)
    body_profile: BodyProfile = Field(default="neutral")


class HealthResponse(BaseModel):
    """API health status payload."""

    status: str
    model_ready: bool
    version: str


class ShapeParams(BaseModel):
    """Normalized parametric deformation weights relative to baseline proportions."""

    height_scale: float
    chest_scale: float
    waist_scale: float
    hip_scale: float
    arm_scale: float
    thigh_scale: float
    bmi_factor: float


class EstimatedMetrics(BaseModel):
    """Derived anthropometric indices and reconciled measurements."""

    bmi: float
    waist_to_hip_ratio: float
    waist_to_height_ratio: float
    estimated_body_fat_pct: float
    reconciled_measurements: MeasurementsInput
    media_files_processed: int
    silhouette_confidence: float


class ReconstructResponse(BaseModel):
    """Full reconstruction response containing parameters, metrics, and GLB mesh."""

    shape_params: ShapeParams
    estimated_metrics: EstimatedMetrics
    glb_base64: str


class DeformJsonResponse(BaseModel):
    """JSON-wrapped deformed mesh response."""

    shape_params: ShapeParams
    glb_base64: str
    vertex_count: int
    face_count: int
