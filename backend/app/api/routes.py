"""FastAPI route definitions for health, mesh deformation, and reconstruction."""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response
from pydantic import ValidationError
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import settings
from app.schemas import (
    DeformJsonResponse,
    HealthResponse,
    MeasurementsInput,
    ReconstructResponse,
)
from app.services.estimator import reconcile_and_estimate
from app.services.mesh_generator import generate_body_glb

limiter = Limiter(key_func=get_remote_address)
router = APIRouter()


@router.get("/health", response_model=HealthResponse, tags=["system"])
async def health_check() -> HealthResponse:
    """Return service liveness and model readiness."""
    return HealthResponse(
        status="ok",
        model_ready=True,
        version=settings.app_version,
    )


@router.post(
    "/api/v1/deform",
    response_model=None,
    tags=["mesh"],
)
@limiter.limit(settings.rate_limit_default)
async def deform_mesh(
    request: Request,
    payload: MeasurementsInput,
    response_format: Literal["glb", "json"] = Query(default="glb"),
) -> Response | DeformJsonResponse:
    """Generate a deformed 3D humanoid GLB from anthropometric measurements."""
    glb_bytes, shape_params, vertex_count, face_count = generate_body_glb(payload)

    if response_format == "json":
        return DeformJsonResponse(
            shape_params=shape_params,
            glb_base64=base64.b64encode(glb_bytes).decode("ascii"),
            vertex_count=vertex_count,
            face_count=face_count,
        )

    return Response(
        content=glb_bytes,
        media_type="model/gltf-binary",
        headers={"Content-Disposition": 'inline; filename="human_mesh.glb"'},
    )


@router.post(
    "/api/v1/reconstruct",
    response_model=ReconstructResponse,
    tags=["mesh"],
)
@limiter.limit(settings.rate_limit_default)
async def reconstruct_mesh(
    request: Request,
    measurements: str = Form(...),
    images: list[UploadFile] = File(default=[]),
) -> ReconstructResponse:
    """Ephemerally process optional reference media and measurements to reconstruct a 3D mesh."""
    try:
        parsed_measurements = MeasurementsInput.model_validate_json(measurements)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=exc.errors()) from exc

    allowed_extensions = settings.allowed_image_extensions | settings.allowed_video_extensions
    media_items: list[tuple[bytes, str, bool]] = []

    for upload in images:
        filename = upload.filename or ""
        ext = Path(filename).suffix.lower()
        if ext not in allowed_extensions:
            raise HTTPException(
                status_code=415,
                detail=f"Unsupported file extension '{ext or 'none'}'.",
            )

        content_type = (upload.content_type or "").lower()
        if content_type and content_type not in settings.allowed_mime_types:
            raise HTTPException(
                status_code=415,
                detail=f"Unsupported media type '{content_type}'.",
            )

        # Read at most max_upload_size_bytes + 1 to enforce strict size cap in memory
        data = await upload.read(settings.max_upload_size_bytes + 1)
        await upload.close()

        if len(data) > settings.max_upload_size_bytes:
            raise HTTPException(
                status_code=413,
                detail=(
                    f"File '{filename}' exceeds the maximum allowed size of "
                    f"{settings.max_upload_size_bytes // (1024 * 1024)} MB."
                ),
            )
        if len(data) == 0:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{filename}' is empty.")

        is_video = ext in settings.allowed_video_extensions
        media_items.append((data, ext, is_video))

    estimated_metrics = reconcile_and_estimate(parsed_measurements, media_items)
    glb_bytes, shape_params, _, _ = generate_body_glb(estimated_metrics.reconciled_measurements)

    return ReconstructResponse(
        shape_params=shape_params,
        estimated_metrics=estimated_metrics,
        glb_base64=base64.b64encode(glb_bytes).decode("ascii"),
    )
