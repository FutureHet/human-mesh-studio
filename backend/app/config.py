"""Application configuration powered by Pydantic Settings."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for Human Mesh Studio API."""

    app_version: str = "1.0.0"
    allowed_origins: list[str] = [
        "https://futurehet.github.io",
        "http://localhost:5173",
    ]
    max_upload_size_bytes: int = 5 * 1024 * 1024
    allowed_image_extensions: set[str] = {".jpg", ".jpeg", ".png", ".webp"}
    allowed_video_extensions: set[str] = {".mp4", ".webm", ".mov"}
    allowed_mime_types: set[str] = {
        "image/jpeg",
        "image/png",
        "image/webp",
        "video/mp4",
        "video/webm",
        "video/quicktime",
    }
    rate_limit_default: str = "30/minute"

    model_config = SettingsConfigDict(env_prefix="HMS_", extra="ignore")


settings = Settings()
