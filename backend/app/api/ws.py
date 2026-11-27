import json
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.ai.gesture_engine import recognize_gesture_sequence
from app.core.security import decode_access_token
from app.database.session import SessionLocal
from app.models.entities import Gesture, User
from app.services.translation_service import translate_text

router = APIRouter(tags=["WebSocket Live Recognition"])


@router.websocket("/ws/recognize")
async def websocket_recognize(websocket: WebSocket):
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4001)
        return

    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except Exception:
        await websocket.close(code=4001)
        return

    await websocket.accept()
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
        if not user:
            await websocket.close(code=4001)
            return

        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            frames = data.get("frames", [])
            preferred_language = data.get("preferred_language")

            if not frames:
                await websocket.send_json({"recognized": False, "status": "empty_frames"})
                continue

            gestures = db.query(Gesture).filter(Gesture.user_id == user_id).all()
            result = recognize_gesture_sequence(frames, gestures)

            if not result["recognized"]:
                await websocket.send_json(
                    {
                        "recognized": False,
                        "status": result["status"],
                        "confidence": result["confidence"],
                        "threshold_used": result["threshold_used"],
                        "reason": result["reason"],
                        "candidates": result["candidates"],
                    }
                )
                continue

            g: Gesture = result["gesture"]
            lang = preferred_language or g.preferred_language
            if lang == g.preferred_language and g.translated_message:
                translated = g.translated_message
            else:
                tr = translate_text(
                    db,
                    text=g.original_message,
                    target_language=lang,
                    source_language="en",
                    gesture_id=g.id,
                    offline_only=bool(user.settings and user.settings.offline_mode),
                )
                translated = tr["translated_text"]

            await websocket.send_json(
                {
                    "recognized": True,
                    "status": "matched",
                    "gesture_id": g.id,
                    "gesture_name": g.name,
                    "original_message": g.original_message,
                    "translated_message": translated,
                    "language": lang,
                    "voice_gender": g.voice_gender,
                    "speech_rate": g.speech_rate,
                    "speech_volume": g.speech_volume,
                    "confidence": result["confidence"],
                    "threshold_used": result["threshold_used"],
                    "is_emergency": g.is_emergency,
                    "reason": result["reason"],
                    "candidates": result["candidates"],
                }
            )
    except WebSocketDisconnect:
        return
    finally:
        db.close()
