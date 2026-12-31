"""End-to-end API tests for Human Mesh Studio backend."""

from __future__ import annotations

import base64
import io
import json

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.config import settings
from app.main import app

client = TestClient(app)


def _make_silhouette_png_bytes() -> bytes:
    """Create an in-memory PNG image with a simple centered human-like silhouette."""
    img = Image.new("RGB", (240, 480), color=(245, 245, 245))
    draw = ImageDraw.Draw(img)
    # Head
    draw.ellipse((98, 30, 142, 84), fill=(40, 40, 45))
    # Torso
    draw.polygon(
        [(76, 94), (164, 94), (146, 210), (156, 265), (84, 265), (94, 210)],
        fill=(40, 40, 45),
    )
    # Legs
    draw.rectangle((86, 265, 114, 450), fill=(40, 40, 45))
    draw.rectangle((126, 265, 154, 450), fill=(40, 40, 45))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "model_ready": True,
        "version": "1.0.0",
    }


def test_deform_returns_binary_glb() -> None:
    payload = {
        "height_cm": 180.0,
        "weight_kg": 78.0,
        "chest_cm": 100.0,
        "waist_cm": 82.0,
        "hip_cm": 98.0,
        "arm_cm": 34.0,
        "thigh_cm": 57.0,
    }
    response = client.post("/api/v1/deform", json=payload)
    assert response.status_code == 200
    assert response.headers["content-type"] == "model/gltf-binary"
    assert response.content[:4] == b"glTF"
    assert len(response.content) > 1000


def test_deform_returns_json_format() -> None:
    payload = {
        "height_cm": 168.0,
        "weight_kg": 62.0,
        "chest_cm": 90.0,
        "waist_cm": 72.0,
        "hip_cm": 94.0,
        "arm_cm": 28.0,
        "thigh_cm": 52.0,
    }
    response = client.post("/api/v1/deform?response_format=json", json=payload)
    assert response.status_code == 200
    body = response.json()

    assert "shape_params" in body
    assert "glb_base64" in body
    assert body["vertex_count"] > 100
    assert body["face_count"] > 100

    decoded = base64.b64decode(body["glb_base64"])
    assert decoded[:4] == b"glTF"
    assert body["shape_params"]["height_scale"] == round(168.0 / 175.0, 4)


def test_reconstruct_measurements_only() -> None:
    measurements = {
        "height_cm": 175.0,
        "weight_kg": 72.0,
        "chest_cm": 96.0,
        "waist_cm": 80.0,
        "hip_cm": 96.0,
        "arm_cm": 32.0,
        "thigh_cm": 55.0,
    }
    response = client.post(
        "/api/v1/reconstruct",
        data={"measurements": json.dumps(measurements)},
    )
    assert response.status_code == 200
    body = response.json()

    assert body["estimated_metrics"]["media_files_processed"] == 0
    assert body["estimated_metrics"]["silhouette_confidence"] == 0.0
    assert base64.b64decode(body["glb_base64"])[:4] == b"glTF"


def test_reconstruct_with_in_memory_png() -> None:
    measurements = {
        "height_cm": 175.0,
        "weight_kg": 72.0,
        "chest_cm": 96.0,
        "waist_cm": 80.0,
        "hip_cm": 96.0,
        "arm_cm": 32.0,
        "thigh_cm": 55.0,
    }
    png_bytes = _make_silhouette_png_bytes()
    response = client.post(
        "/api/v1/reconstruct",
        data={"measurements": json.dumps(measurements)},
        files=[("images", ("front.png", png_bytes, "image/png"))],
    )
    assert response.status_code == 200
    body = response.json()

    metrics = body["estimated_metrics"]
    assert metrics["media_files_processed"] == 1
    assert metrics["silhouette_confidence"] > 0.0
    assert 15.0 < metrics["bmi"] < 35.0
    assert base64.b64decode(body["glb_base64"])[:4] == b"glTF"


def test_reconstruct_rejects_oversized_file() -> None:
    measurements = json.dumps({"height_cm": 175.0, "weight_kg": 72.0})
    oversized = b"\x89PNG\r\n\x1a\n" + (b"\x00" * settings.max_upload_size_bytes)
    response = client.post(
        "/api/v1/reconstruct",
        data={"measurements": measurements},
        files=[("images", ("huge.png", oversized, "image/png"))],
    )
    assert response.status_code == 413


def test_reconstruct_rejects_disallowed_file_type() -> None:
    measurements = json.dumps({"height_cm": 175.0, "weight_kg": 72.0})
    response = client.post(
        "/api/v1/reconstruct",
        data={"measurements": measurements},
        files=[("images", ("malware.exe", b"MZ\x90\x00", "application/octet-stream"))],
    )
    assert response.status_code in (400, 415)


def test_cors_allows_configured_origins_and_blocks_arbitrary_origin() -> None:
    for origin in ("https://futurehet.github.io", "http://localhost:5173"):
        resp = client.options(
            "/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == origin

    blocked = client.options(
        "/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None


def test_deform_supports_body_profiles() -> None:
    glb_payloads: dict[str, bytes] = {}
    for profile in ("neutral", "athletic", "masculine", "feminine"):
        response = client.post(
            "/api/v1/deform",
            json={
                "height_cm": 175.0,
                "weight_kg": 72.0,
                "chest_cm": 96.0,
                "waist_cm": 80.0,
                "hip_cm": 96.0,
                "arm_cm": 32.0,
                "thigh_cm": 55.0,
                "body_profile": profile,
            },
        )
        assert response.status_code == 200
        assert response.content[:4] == b"glTF"
        glb_payloads[profile] = response.content

    assert glb_payloads["masculine"] != glb_payloads["feminine"]
    assert glb_payloads["athletic"] != glb_payloads["neutral"]
