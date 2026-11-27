from pathlib import Path
import sys
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database.base import Base  # noqa: E402
from app.database.session import get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_gesturevoice.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _fk(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def make_hand_frames(spread_factor: float = 1.0, curl_index: float = 1.0, n_frames: int = 8):
    """Generate synthetic 21-point MediaPipe hand landmark frames with controllable shape."""
    frames = []
    for f in range(n_frames):
        dx = 0.01 * f
        pts = []
        # 0: wrist
        pts.append({"x": 0.5 + dx, "y": 0.8, "z": 0.0})
        # 1..4: thumb
        for i in range(1, 5):
            pts.append({"x": 0.46 - 0.02 * i * spread_factor + dx, "y": 0.78 - 0.04 * i, "z": 0.0})
        # 5..8: index
        for i in range(1, 5):
            pts.append({"x": 0.48 + dx, "y": 0.7 - 0.06 * i * curl_index, "z": 0.0})
        # 9..12: middle
        for i in range(1, 5):
            pts.append({"x": 0.5 + dx, "y": 0.69 - 0.065 * i, "z": 0.0})
        # 13..16: ring
        for i in range(1, 5):
            pts.append({"x": 0.52 + 0.01 * spread_factor + dx, "y": 0.7 - 0.06 * i, "z": 0.0})
        # 17..20: pinky
        for i in range(1, 5):
            pts.append({"x": 0.55 + 0.02 * spread_factor + dx, "y": 0.72 - 0.05 * i, "z": 0.0})
        frames.append({"timestamp_ms": f * 50, "hand_landmarks": [pts], "handedness": "Right"})
    return frames
