from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


class LandmarkPoint(BaseModel):
    x: float
    y: float
    z: float = 0.0
    visibility: Optional[float] = None


class LandmarkFrame(BaseModel):
    timestamp_ms: int = Field(default=0, ge=0)
    hand_landmarks: List[List[LandmarkPoint]] = Field(default_factory=list)
    pose_landmarks: Optional[List[LandmarkPoint]] = None
    handedness: Optional[str] = None


class GestureCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="daily", max_length=50)
    gesture_type: str = Field(default="dynamic", pattern="^(static|dynamic)$")
    original_message: str = Field(min_length=1, max_length=500)
    preferred_language: str = Field(default="en", max_length=20)
    voice_gender: str = Field(default="female", max_length=20)
    voice_name: Optional[str] = Field(default=None, max_length=120)
    speech_rate: float = Field(default=1.0, ge=0.5, le=2.0)
    speech_volume: float = Field(default=1.0, ge=0.0, le=1.0)
    confidence_threshold: float = Field(default=0.72, ge=0.35, le=0.98)
    is_emergency: bool = False


class GestureUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    category: Optional[str] = Field(default=None, max_length=50)
    gesture_type: Optional[str] = Field(default=None, pattern="^(static|dynamic)$")
    original_message: Optional[str] = Field(default=None, min_length=1, max_length=500)
    preferred_language: Optional[str] = Field(default=None, max_length=20)
    voice_gender: Optional[str] = Field(default=None, max_length=20)
    voice_name: Optional[str] = Field(default=None, max_length=120)
    speech_rate: Optional[float] = Field(default=None, ge=0.5, le=2.0)
    speech_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    confidence_threshold: Optional[float] = Field(default=None, ge=0.35, le=0.98)
    is_emergency: Optional[bool] = None


class GestureSampleCreate(BaseModel):
    condition_tag: str = Field(default="standard", max_length=80)
    frames: List[LandmarkFrame] = Field(min_length=1, max_length=240)


class GestureTrainRequest(BaseModel):
    recompute_from_samples: bool = True


class GestureTestRequest(BaseModel):
    frames: List[LandmarkFrame] = Field(min_length=1, max_length=240)


class GestureRecognizeRequest(BaseModel):
    frames: List[LandmarkFrame] = Field(min_length=1, max_length=240)
    preferred_language: Optional[str] = None
    confidence_threshold: Optional[float] = Field(default=None, ge=0.35, le=0.98)
    log_history: bool = True


class GestureSampleOut(BaseModel):
    id: int
    sample_index: int
    condition_tag: str
    frame_count: int
    duration_ms: int
    quality_score: float
    created_at: datetime

    model_config = {"from_attributes": True}


class GestureOut(BaseModel):
    id: int
    user_id: int
    name: str
    category: str
    gesture_type: str
    original_message: str
    preferred_language: str
    translated_message: Optional[str] = None
    voice_gender: str
    voice_name: Optional[str] = None
    speech_rate: float
    speech_volume: float
    confidence_threshold: float
    is_emergency: bool
    is_trained: bool
    preview_svg: Optional[str] = None
    usage_count: int
    correct_count: int
    incorrect_count: int
    last_used_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    sample_count: int = 0
    accuracy_score: Optional[float] = None
    prototype_json: Optional[dict[str, Any]] = None

    model_config = {"from_attributes": True}


class GestureDetailOut(GestureOut):
    training_samples: List[GestureSampleOut] = Field(default_factory=list)


class GestureMatchCandidate(BaseModel):
    gesture_id: int
    gesture_name: str
    confidence: float
    static_similarity: float
    temporal_similarity: float


class GestureRecognizeResponse(BaseModel):
    recognized: bool
    status: str  # matched | unknown | no_trained_gestures | low_quality
    gesture_id: Optional[int] = None
    gesture_name: Optional[str] = None
    original_message: Optional[str] = None
    translated_message: Optional[str] = None
    language: Optional[str] = None
    voice_gender: Optional[str] = None
    voice_name: Optional[str] = None
    speech_rate: float = 1.0
    speech_volume: float = 1.0
    confidence: float = 0.0
    threshold_used: float = 0.72
    is_emergency: bool = False
    reason: str
    candidates: List[GestureMatchCandidate] = Field(default_factory=list)


class FeedbackCreate(BaseModel):
    predicted_gesture_id: Optional[int] = None
    expected_gesture_id: Optional[int] = None
    confidence_score: Optional[float] = None
    is_correct: bool = False
    notes: Optional[str] = Field(default=None, max_length=500)
