from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import CommunicationHistory, User, VoicePreference
from app.schemas.communication import (
    CommunicationLogCreate,
    CommunicationLogOut,
    SpeechRequest,
    SpeechResponse,
    TranslateRequest,
    TranslateResponse,
    VoicePreferenceCreate,
    VoicePreferenceOut,
)
from app.services.translation_service import SUPPORTED_LANGUAGES, translate_text
from app.services.tts_service import generate_speech_payload, list_voices_for_language

router = APIRouter(tags=["Multilingual Communication & Speech"])


@router.get("/languages")
def list_supported_languages():
    return [
        {"code": code, **meta}
        for code, meta in SUPPORTED_LANGUAGES.items()
    ]


@router.get("/speech/voices")
def list_neural_voices(language: str | None = Query(default=None)):
    return list_voices_for_language(language)


@router.post("/translate", response_model=TranslateResponse)
def translate_endpoint(
    payload: TranslateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    offline = payload.offline_only or bool(current_user.settings and current_user.settings.offline_mode)
    result = translate_text(
        db=db,
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        gesture_id=payload.gesture_id,
        offline_only=offline,
        force_refresh=payload.force_refresh,
    )
    return TranslateResponse(**result)


@router.post("/speech/generate", response_model=SpeechResponse)
def generate_speech_endpoint(
    payload: SpeechRequest,
    _current_user: User = Depends(get_current_user),
):
    result = generate_speech_payload(
        text=payload.text,
        language=payload.language,
        voice_gender=payload.voice_gender,
        voice_name=payload.voice_name,
        speech_rate=payload.speech_rate,
        speech_volume=payload.speech_volume,
        requested_provider=payload.provider,
    )
    return SpeechResponse(**result)


@router.get("/communication/history", response_model=List[CommunicationLogOut])
def get_communication_history(
    limit: int = Query(default=50, ge=1, le=200),
    skip: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(CommunicationHistory)
        .filter(CommunicationHistory.user_id == current_user.id)
        .order_by(CommunicationHistory.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [CommunicationLogOut.model_validate(r) for r in rows]


@router.post("/communication/history", response_model=CommunicationLogOut, status_code=status.HTTP_201_CREATED)
def create_communication_log(
    payload: CommunicationLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = CommunicationHistory(
        user_id=current_user.id,
        gesture_id=payload.gesture_id,
        mode=payload.mode,
        recognized_gesture_name=payload.recognized_gesture_name,
        original_message=payload.original_message,
        translated_message=payload.translated_message,
        language=payload.language,
        confidence=payload.confidence,
        was_spoken=payload.was_spoken,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return CommunicationLogOut.model_validate(row)


@router.delete("/communication/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_communication_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(CommunicationHistory).filter(CommunicationHistory.user_id == current_user.id).delete()
    db.commit()
    return None


@router.get("/voice-profiles", response_model=List[VoicePreferenceOut])
def list_voice_profiles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(VoicePreference)
        .filter(VoicePreference.user_id == current_user.id)
        .order_by(VoicePreference.is_default.desc(), VoicePreference.created_at.asc())
        .all()
    )
    return [VoicePreferenceOut.model_validate(r) for r in rows]


@router.post("/voice-profiles", response_model=VoicePreferenceOut, status_code=status.HTTP_201_CREATED)
def create_voice_profile(
    payload: VoicePreferenceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        db.query(VoicePreference).filter(VoicePreference.user_id == current_user.id).update(
            {"is_default": False}
        )
    row = VoicePreference(
        user_id=current_user.id,
        profile_name=payload.profile_name.strip(),
        language=payload.language,
        voice_gender=payload.voice_gender,
        voice_name=payload.voice_name,
        speech_rate=payload.speech_rate,
        speech_volume=payload.speech_volume,
        speech_pitch=payload.speech_pitch,
        is_default=payload.is_default,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return VoicePreferenceOut.model_validate(row)


@router.delete("/voice-profiles/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_voice_profile(
    profile_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(VoicePreference)
        .filter(VoicePreference.id == profile_id, VoicePreference.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Voice profile not found.")
    db.delete(row)
    db.commit()
    return None
