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
    monkeypatch.setenv("VERCEL_URL", "gesturevoice-ai-5g9z.vercel.app")

    s = Settings()
    assert s.is_vercel is True
    assert s.UPLOAD_DIR == VERCEL_UPLOAD_DIR
    assert s.DATABASE_URL == VERCEL_SQLITE_URL
    assert "https://gesturevoice-ai-5g9z.vercel.app" in s.cors_origins_list
    assert "https://gesture-voice-ai-one.vercel.app" in s.cors_origins_list


def test_vercel_preserves_explicit_postgres_database_url(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@db.example.com:5432/gv")
    monkeypatch.setenv("UPLOAD_DIR", "/var/backend/uploads")

    s = Settings()
    assert s.UPLOAD_DIR == VERCEL_UPLOAD_DIR
    assert s.DATABASE_URL == "postgresql+psycopg://user:pass@db.example.com:5432/gv"

    get_settings.cache_clear()


def test_vercel_docs_openapi_and_health_routes(client):
    root = client.get("/")
    assert root.status_code == 200
    assert root.json()["docs_url"] == "/api/docs"

    assert client.get("/health").status_code == 200
    assert client.get("/api/health").status_code == 200

    docs = client.get("/api/docs")
    assert docs.status_code == 200
    assert "Swagger UI" in docs.text

    schema = client.get("/api/openapi.json")
    assert schema.status_code == 200
    assert "/api/auth/login" in schema.json()["paths"]

    legacy_docs = client.get("/docs", follow_redirects=False)
    assert legacy_docs.status_code in (302, 307)
    assert legacy_docs.headers["location"] == "/api/docs"
