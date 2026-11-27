from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class SettingsOut(BaseModel):
    preferred_language: str
    preferred_voice_gender: str
    preferred_voice_name: Optional[str] = None
    speech_rate: float
    speech_volume: float
    confidence_threshold: float
    cooldown_seconds: float
    mirror_camera: bool
    enable_pose_tracking: bool
    cloud_processing_consent: bool
    store_raw_video: bool
    theme_mode: str
    accessibility_mode: bool
    high_contrast: bool
    large_controls: bool
    offline_mode: bool
    family_mode_enabled: bool
    updated_at: datetime

    model_config = {"from_attributes": True}


class SettingsUpdate(BaseModel):
    preferred_language: Optional[str] = Field(default=None, max_length=20)
    preferred_voice_gender: Optional[str] = Field(default=None, max_length=20)
    preferred_voice_name: Optional[str] = Field(default=None, max_length=120)
    speech_rate: Optional[float] = Field(default=None, ge=0.5, le=2.0)
    speech_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    confidence_threshold: Optional[float] = Field(default=None, ge=0.35, le=0.98)
    cooldown_seconds: Optional[float] = Field(default=None, ge=0.5, le=10.0)
    mirror_camera: Optional[bool] = None
    enable_pose_tracking: Optional[bool] = None
    cloud_processing_consent: Optional[bool] = None
    store_raw_video: Optional[bool] = None
    theme_mode: Optional[str] = Field(default=None, max_length=20)
    accessibility_mode: Optional[bool] = None
    high_contrast: Optional[bool] = None
    large_controls: Optional[bool] = None
    offline_mode: Optional[bool] = None
    family_mode_enabled: Optional[bool] = None
