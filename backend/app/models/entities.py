from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reset_token: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    reset_token_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    profile: Mapped[Optional["UserProfile"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    settings: Mapped[Optional["UserSettings"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    gestures: Mapped[list["Gesture"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    voice_preferences: Mapped[list["VoicePreference"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    communication_history: Mapped[list["CommunicationHistory"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    emergency_contacts: Mapped[list["EmergencyContact"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    feedback_reports: Mapped[list["FeedbackReport"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    accessibility_needs: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    family_pin_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="profile")


class Gesture(Base):
    __tablename__ = "gestures"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(50), default="daily", nullable=False)
    gesture_type: Mapped[str] = mapped_column(String(20), default="dynamic", nullable=False)  # static | dynamic
    original_message: Mapped[str] = mapped_column(Text, nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    translated_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    voice_gender: Mapped[str] = mapped_column(String(20), default="female", nullable=False)
    voice_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    speech_rate: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    speech_volume: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    confidence_threshold: Mapped[float] = mapped_column(Float, default=0.72, nullable=False)
    is_emergency: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_trained: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    prototype_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    preview_svg: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    usage_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="gestures")
    training_samples: Mapped[list["GestureTrainingSample"]] = relationship(
        back_populates="gesture", cascade="all, delete-orphan"
    )
    translations: Mapped[list["Translation"]] = relationship(
        back_populates="gesture", cascade="all, delete-orphan"
    )


class GestureTrainingSample(Base):
    __tablename__ = "gesture_training_samples"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gesture_id: Mapped[int] = mapped_column(ForeignKey("gestures.id", ondelete="CASCADE"), index=True, nullable=False)
    sample_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    condition_tag: Mapped[str] = mapped_column(String(80), default="standard", nullable=False)
    frame_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quality_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    feature_vector: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    gesture: Mapped["Gesture"] = relationship(back_populates="training_samples")
    landmarks: Mapped[list["GestureLandmark"]] = relationship(
        back_populates="sample", cascade="all, delete-orphan"
    )


class GestureLandmark(Base):
    __tablename__ = "gesture_landmarks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sample_id: Mapped[int] = mapped_column(
        ForeignKey("gesture_training_samples.id", ondelete="CASCADE"), index=True, nullable=False
    )
    frame_index: Mapped[int] = mapped_column(Integer, nullable=False)
    timestamp_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    hand_landmarks: Mapped[list] = mapped_column(JSON, nullable=False)
    pose_landmarks: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    handedness: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    sample: Mapped["GestureTrainingSample"] = relationship(back_populates="landmarks")


class Translation(Base):
    __tablename__ = "translations"
    __table_args__ = (
        UniqueConstraint("source_text", "source_language", "target_language", name="uq_translation_cache"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gesture_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("gestures.id", ondelete="CASCADE"), nullable=True
    )
    source_text: Mapped[str] = mapped_column(String(500), nullable=False)
    source_language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    target_language: Mapped[str] = mapped_column(String(20), nullable=False)
    translated_text: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(String(50), default="builtin", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    gesture: Mapped[Optional["Gesture"]] = relationship(back_populates="translations")


class VoicePreference(Base):
    __tablename__ = "voice_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    profile_name: Mapped[str] = mapped_column(String(80), nullable=False)
    language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    voice_gender: Mapped[str] = mapped_column(String(20), default="female", nullable=False)
    voice_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    speech_rate: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    speech_volume: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    speech_pitch: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="voice_preferences")


class CommunicationHistory(Base):
    __tablename__ = "communication_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    gesture_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("gestures.id", ondelete="SET NULL"), nullable=True
    )
    mode: Mapped[str] = mapped_column(String(30), default="gesture", nullable=False)  # gesture | text | quick | emergency
    recognized_gesture_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    original_message: Mapped[str] = mapped_column(Text, nullable=False)
    translated_message: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    was_spoken: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True, nullable=False)

    user: Mapped["User"] = relationship(back_populates="communication_history")


class EmergencyContact(Base):
    __tablename__ = "emergency_contacts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    relationship_label: Mapped[str] = mapped_column(String(60), default="Family", nullable=False)
    phone_number: Mapped[str] = mapped_column(String(40), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="emergency_contacts")


class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(20), default="en", nullable=False)
    preferred_voice_gender: Mapped[str] = mapped_column(String(20), default="female", nullable=False)
    preferred_voice_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    speech_rate: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    speech_volume: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    confidence_threshold: Mapped[float] = mapped_column(Float, default=0.72, nullable=False)
    cooldown_seconds: Mapped[float] = mapped_column(Float, default=2.5, nullable=False)
    mirror_camera: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    enable_pose_tracking: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    cloud_processing_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    store_raw_video: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    theme_mode: Mapped[str] = mapped_column(String(20), default="midnight", nullable=False)
    accessibility_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    high_contrast: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    large_controls: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    offline_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    family_mode_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="settings")


class FeedbackReport(Base):
    __tablename__ = "feedback_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    predicted_gesture_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("gestures.id", ondelete="SET NULL"), nullable=True
    )
    expected_gesture_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("gestures.id", ondelete="SET NULL"), nullable=True
    )
    confidence_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user: Mapped["User"] = relationship(back_populates="feedback_reports")
