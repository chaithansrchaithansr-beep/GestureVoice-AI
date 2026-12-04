import time
from collections import defaultdict, deque
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings


class InMemoryRateLimitMiddleware(BaseHTTPMiddleware):
    """Simple sliding-window rate limiter per client IP."""

    def __init__(self, app):
        super().__init__(app)
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        settings = get_settings()
        limit = settings.RATE_LIMIT_PER_MINUTE
        if limit <= 0 or request.url.path in (
            "/",
            "/health",
            "/api/health",
            "/docs",
            "/api/docs",
            "/redoc",
            "/api/redoc",
            "/openapi.json",
            "/api/openapi.json",
        ):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window_start = now - 60.0
        queue = self._hits[client_ip]
        while queue and queue[0] < window_start:
            queue.popleft()

        if len(queue) >= limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please slow down and try again."},
            )

        queue.append(now)
        return await call_next(request)
