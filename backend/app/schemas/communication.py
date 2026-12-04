from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    source_language: str = Field(default="auto", max_length=20)
    target_language: str = Field(min_length=2, max_length=20)
    gesture_id: Optional[int] = None
    offline_only: bool = False
    force_refresh: bool = False


class TranslateResponse(BaseModel):
    source_text: str
    source_language: str
    target_language: str
    translated_text: str
    provider: str
    cached: bool = False
    is_fallback_untranslated: bool = False
    warning: Optional[str] = None


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    language: str = Field(default="en", max_length=20)
    voice_gender: str = Field(default="female", max_length=20)
    voice_name: Optional[str] = None
    speech_rate: float = Field(default=1.0, ge=0.5, le=2.0)
    speech_volume: float = Field(default=1.0, ge=0.0, le=1.0)
    provider: Optional[str] = None


class SpeechResponse(BaseModel):
    mode: str  # server_audio | browser_tts
    provider: str
    language: str
    locale: str
    audio_base64: Optional[str] = None
    mime_type: Optional[str] = None
    text: str
    voice_gender: str
    voice_used: Optional[str] = None
    speech_rate: float
    speech_volume: float
    warning: Optional[str] = None


class CommunicationLogCreate(BaseModel):
    gesture_id: Optional[int] = None
    mode: str = Field(default="text", pattern="^(gesture|text|quick|emergency)$")
    recognized_gesture_name: Optional[str] = None
    original_message: str = Field(min_length=1, max_length=1000)
    translated_message: str = Field(min_length=1, max_length=1000)
    language: str = Field(default="en", max_length=20)
    confidence: Optional[float] = None
    was_spoken: bool = True


class CommunicationLogOut(BaseModel):
    id: int
    gesture_id: Optional[int] = None
    mode: str
    recognized_gesture_name: Optional[str] = None
    original_message: str
    translated_message: str
    language: str
    confidence: Optional[float] = None
    was_spoken: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class VoicePreferenceCreate(BaseModel):
    profile_name: str = Field(min_length=1, max_length=80)
    language: str = Field(default="en", max_length=20)
    voice_gender: str = Field(default="female", max_length=20)
    voice_name: Optional[str] = Field(default=None, max_length=120)
    speech_rate: float = Field(default=1.0, ge=0.5, le=2.0)
    speech_volume: float = Field(default=1.0, ge=0.0, le=1.0)
    speech_pitch: float = Field(default=1.0, ge=0.5, le=2.0)
    is_default: bool = False


class VoicePreferenceOut(BaseModel):
    id: int
    profile_name: str
    language: str
    voice_gender: str
    voice_name: Optional[str] = None
    speech_rate: float
    speech_volume: float
    speech_pitch: float
    is_default: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AssistantRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=1000)
    context_category: Optional[str] = None


class SuggestedGestureItem(BaseModel):
    name: str
    category: str
    message: str
    gesture_tip: str


class AssistantResponse(BaseModel):
    reply: str
    suggested_gestures: List[SuggestedGestureItem] = Field(default_factory=list)
    recording_tips: List[str] = Field(default_factory=list)
    quick_phrases: List[str] = Field(default_factory=list)
