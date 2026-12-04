from functools import lru_cache
import os
from pathlib import Path
from typing import List
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]
REPO_DIR = BACKEND_DIR.parent
ENV_FILE = REPO_DIR / ".env" if (REPO_DIR / ".env").exists() else BACKEND_DIR / ".env"

VERCEL_UPLOAD_DIR = "/tmp/gesturevoice-uploads"
VERCEL_SQLITE_URL = "sqlite:////tmp/gesturevoice.db"


def is_vercel_runtime() -> bool:
    """Return True when running inside Vercel's serverless environment."""
    vercel_flag = os.getenv("VERCEL", "").strip().lower()
    return vercel_flag in ("1", "true", "yes") or bool(os.getenv("VERCEL_ENV"))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "GESTUREVOICE AI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_PREFIX: str = "/api"

    SECRET_KEY: str = "dev-gesturevoice-ai-secret-key-change-in-production-9f8e7d6c"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'gesturevoice.db').as_posix()}"

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    RATE_LIMIT_PER_MINUTE: int = 180
    MAX_UPLOAD_MB: int = 5

    TRANSLATION_PROVIDER: str = "builtin_auto"
    GOOGLE_TRANSLATE_API_KEY: str = ""
    LIBRETRANSLATE_URL: str = ""
    LIBRETRANSLATE_API_KEY: str = ""

    TTS_PROVIDER: str = "auto"
    OPENAI_API_KEY: str = ""
    ELEVENLABS_API_KEY: str = ""

    UPLOAD_DIR: str = str(BACKEND_DIR / "uploads")

    @property
    def is_vercel(self) -> bool:
        return is_vercel_runtime()

    @model_validator(mode="after")
    def _configure_vercel_paths(self) -> "Settings":
        if is_vercel_runtime():
            # Vercel's application filesystem (/var/task, /var/...) is read-only;
            # only /tmp is writable in serverless functions.
            if not self.UPLOAD_DIR.startswith("/tmp"):
                self.UPLOAD_DIR = VERCEL_UPLOAD_DIR
            if self.DATABASE_URL.startswith("sqlite") and "/tmp/" not in self.DATABASE_URL:
                self.DATABASE_URL = VERCEL_SQLITE_URL
        return self

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        if is_vercel_runtime():
            default_vercel_frontend = "https://gesture-voice-ai-one.vercel.app"
            if default_vercel_frontend not in origins:
                origins.append(default_vercel_frontend)
            for env_key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
                host = os.getenv(env_key, "").strip()
                if host:
                    url = host if host.startswith("http") else f"https://{host}"
                    if url not in origins:
                        origins.append(url)
        return origins


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    return settings
