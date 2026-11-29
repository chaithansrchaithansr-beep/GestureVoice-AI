from pathlib import Path

from app.core.config import BACKEND_DIR, VERCEL_SQLITE_URL, VERCEL_UPLOAD_DIR, Settings, get_settings


def test_local_settings_preserve_backend_uploads_and_db(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("UPLOAD_DIR", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    s = Settings()
    assert s.is_vercel is False
    assert Path(s.UPLOAD_DIR) == BACKEND_DIR / "uploads"
    assert s.DATABASE_URL.endswith("/backend/gesturevoice.db")


def test_vercel_settings_use_tmp_upload_and_tmp_sqlite_fallback(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("UPLOAD_DIR", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("VERCEL_URL", "gesturevoice-ai.vercel.app")

    s = Settings()
    assert s.is_vercel is True
    assert s.UPLOAD_DIR == VERCEL_UPLOAD_DIR
    assert s.DATABASE_URL == VERCEL_SQLITE_URL
    assert "https://gesturevoice-ai.vercel.app" in s.cors_origins_list


def test_vercel_preserves_explicit_postgres_database_url(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@db.example.com:5432/gv")
    monkeypatch.setenv("UPLOAD_DIR", "/var/backend/uploads")

    s = Settings()
    assert s.UPLOAD_DIR == VERCEL_UPLOAD_DIR
    assert s.DATABASE_URL == "postgresql+psycopg://user:pass@db.example.com:5432/gv"

    get_settings.cache_clear()
