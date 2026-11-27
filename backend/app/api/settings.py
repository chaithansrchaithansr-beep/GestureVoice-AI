from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import User, UserSettings
from app.schemas.settings import SettingsOut, SettingsUpdate

router = APIRouter(tags=["Settings & Data Export"])


def _ensure_settings(db: Session, user: User) -> UserSettings:
    if user.settings:
        return user.settings
    settings = UserSettings(user_id=user.id)
    db.add(settings)
    db.commit()
    db.refresh(settings)
    return settings


@router.get("/settings", response_model=SettingsOut)
def get_user_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = _ensure_settings(db, current_user)
    return SettingsOut.model_validate(settings)


@router.put("/settings", response_model=SettingsOut)
def update_user_settings(
    payload: SettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = _ensure_settings(db, current_user)
    update_data = payload.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(settings, key, value)
    if payload.preferred_language and current_user.profile:
        current_user.profile.preferred_language = payload.preferred_language
    db.commit()
    db.refresh(settings)
    return SettingsOut.model_validate(settings)


@router.get("/export")
def export_personal_data(
    current_user: User = Depends(get_current_user),
):
    return {
        "exported_by": "GESTUREVOICE AI",
        "user": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "created_at": current_user.created_at.isoformat(),
        },
        "profile": {
            "display_name": current_user.profile.display_name if current_user.profile else current_user.full_name,
            "preferred_language": current_user.profile.preferred_language if current_user.profile else "en",
            "accessibility_needs": current_user.profile.accessibility_needs if current_user.profile else None,
        },
        "gestures": [
            {
                "id": g.id,
                "name": g.name,
                "category": g.category,
                "gesture_type": g.gesture_type,
                "original_message": g.original_message,
                "preferred_language": g.preferred_language,
                "translated_message": g.translated_message,
                "is_emergency": g.is_emergency,
                "is_trained": g.is_trained,
                "sample_count": len(g.training_samples),
                "usage_count": g.usage_count,
            }
            for g in current_user.gestures
        ],
        "voice_profiles": [
            {
                "profile_name": vp.profile_name,
                "language": vp.language,
                "voice_gender": vp.voice_gender,
                "speech_rate": vp.speech_rate,
                "speech_volume": vp.speech_volume,
                "is_default": vp.is_default,
            }
            for vp in current_user.voice_preferences
        ],
        "emergency_contacts": [
            {
                "name": ec.name,
                "relationship_label": ec.relationship_label,
                "phone_number": ec.phone_number,
                "is_primary": ec.is_primary,
            }
            for ec in current_user.emergency_contacts
        ],
    }
