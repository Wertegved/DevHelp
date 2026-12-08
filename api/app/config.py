from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # core
    database_url: str = "postgresql+asyncpg://devhelp:devhelp@localhost:5432/devhelp"
    secret_key: str = "change-me"
    base_url: str = "https://devhelp-pzox.onrender.com"  # public URL; used to build the OAuth redirect URI
    frontend_url: str = ""  # optional separate frontend origin; empty keeps same-origin redirects
    cookie_secure: bool = False  # True behind HTTPS
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    session_days: int = 7
    allow_origins: list[str] = []  # only needed if the frontend is served from another origin
    frontend_dir: str = "../frontend"
    protect_app: bool = True  # /app requires a valid session cookie
    enable_demo: bool = False  # seeds demo users + /auth/demo/{key}. NEVER enable in production.

    # Google OAuth
    google_client_id: str = ""
    google_client_secret: str = ""

    # Groq
    groq_api_key: str = ""
    groq_chat_model: str = "llama-3.3-70b-versatile"
    groq_vision_model: str = "qwen/qwen3.8-27b"

    # Cloudinary
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    cloudinary_folder: str = "devhelp"

    # limits
    max_upload_bytes: int = 8_000_000  # same as the frontend's 8 MB check
    max_drawing_bytes: int = 3_000_000  # Groq vision accepts ~4 MB of base64
    max_drawings_per_analysis: int = 5


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
