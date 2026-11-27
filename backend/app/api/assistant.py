from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.models.entities import User
from app.schemas.communication import AssistantRequest, AssistantResponse
from app.services.assistant_service import (
    DAILY_GESTURE_CATALOG,
    QUICK_PHRASES,
    RECORDING_TIPS,
    generate_assistant_reply,
)

router = APIRouter(prefix="/assistant", tags=["AI Communication Assistant"])


@router.get("/presets")
def get_assistant_presets(_current_user: User = Depends(get_current_user)):
    return {
        "suggested_gestures": DAILY_GESTURE_CATALOG,
        "recording_tips": RECORDING_TIPS,
        "quick_phrases": QUICK_PHRASES,
    }


@router.post("/suggest", response_model=AssistantResponse)
def ask_assistant(
    payload: AssistantRequest,
    _current_user: User = Depends(get_current_user),
):
    result = generate_assistant_reply(payload.prompt, payload.context_category)
    return AssistantResponse(**result)
