from contextlib import asynccontextmanager
import logging
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.api import assistant, auth, communication, emergency, gestures, settings, ws
from app.core.config import get_settings
from app.core.logging_config import setup_logging
from app.core.rate_limit import InMemoryRateLimitMiddleware
from app.database.base import Base
from app.database.session import engine

cfg = get_settings()
setup_logging(cfg.DEBUG)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as exc:
        logger.warning("Database schema initialization skipped or deferred: %s", exc)
    yield


app = FastAPI(
    title="GESTUREVOICE AI API",
    description="Assistive AI gesture-to-voice multilingual communication backend.",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cfg.cors_origins_list,
    allow_origin_regex=r"https://.*\.vercel\.app" if cfg.is_vercel else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(InMemoryRateLimitMiddleware)

uploads_path = Path(cfg.UPLOAD_DIR)
uploads_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")


@app.get("/", tags=["System"])
def root_status():
    return {
        "status": "ok",
        "app": cfg.APP_NAME,
        "environment": "vercel" if cfg.is_vercel else cfg.APP_ENV,
        "docs_url": "/api/docs",
        "openapi_url": "/api/openapi.json",
        "health_url": "/api/health",
    }


@app.get("/health", tags=["System"])
@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "app": cfg.APP_NAME,
        "environment": "vercel" if cfg.is_vercel else cfg.APP_ENV,
    }


@app.get("/docs", include_in_schema=False)
def legacy_docs_redirect():
    return RedirectResponse(url="/api/docs")


@app.get("/redoc", include_in_schema=False)
def legacy_redoc_redirect():
    return RedirectResponse(url="/api/redoc")


@app.get("/openapi.json", include_in_schema=False)
def legacy_openapi_redirect():
    return RedirectResponse(url="/api/openapi.json")


app.include_router(auth.router, prefix=cfg.API_PREFIX)
app.include_router(gestures.router, prefix=cfg.API_PREFIX)
app.include_router(communication.router, prefix=cfg.API_PREFIX)
app.include_router(settings.router, prefix=cfg.API_PREFIX)
app.include_router(emergency.router, prefix=cfg.API_PREFIX)
app.include_router(assistant.router, prefix=cfg.API_PREFIX)
app.include_router(ws.router, prefix=cfg.API_PREFIX)
