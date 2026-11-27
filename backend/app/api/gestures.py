from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.ai.gesture_engine import (
    build_gesture_prototype,
    recognize_gesture_sequence,
    score_gesture_against_prototype,
)
from app.ai.landmark_processor import generate_hand_preview_svg, process_landmark_frames
from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import (
    CommunicationHistory,
    FeedbackReport,
    Gesture,
    GestureLandmark,
    GestureTrainingSample,
    User,
)
from app.schemas.gesture import (
    FeedbackCreate,
    GestureCreate,
    GestureDetailOut,
    GestureOut,
    GestureRecognizeRequest,
    GestureRecognizeResponse,
    GestureSampleCreate,
    GestureSampleOut,
    GestureTestRequest,
    GestureTrainRequest,
    GestureUpdate,
)
from app.services.translation_service import translate_text

router = APIRouter(prefix="/gestures", tags=["Gestures & AI Training"])


def _to_gesture_out(gesture: Gesture) -> GestureOut:
    total_fb = gesture.correct_count + gesture.incorrect_count
    accuracy = round((gesture.correct_count / total_fb) * 100.0, 1) if total_fb > 0 else None
    return GestureOut(
        id=gesture.id,
        user_id=gesture.user_id,
        name=gesture.name,
        category=gesture.category,
        gesture_type=gesture.gesture_type,
        original_message=gesture.original_message,
        preferred_language=gesture.preferred_language,
        translated_message=gesture.translated_message,
        voice_gender=gesture.voice_gender,
        voice_name=gesture.voice_name,
        speech_rate=gesture.speech_rate,
        speech_volume=gesture.speech_volume,
        confidence_threshold=gesture.confidence_threshold,
        is_emergency=gesture.is_emergency,
        is_trained=gesture.is_trained,
        preview_svg=gesture.preview_svg,
        usage_count=gesture.usage_count,
        correct_count=gesture.correct_count,
        incorrect_count=gesture.incorrect_count,
        last_used_at=gesture.last_used_at,
        created_at=gesture.created_at,
        updated_at=gesture.updated_at,
        sample_count=len(gesture.training_samples),
        accuracy_score=accuracy,
        prototype_json=gesture.prototype_json,
    )


def _get_user_gesture(db: Session, user_id: int, gesture_id: int) -> Gesture:
    gesture = (
        db.query(Gesture)
        .filter(Gesture.id == gesture_id, Gesture.user_id == user_id)
        .first()
    )
    if not gesture:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gesture not found.")
    return gesture


@router.post("", response_model=GestureOut, status_code=status.HTTP_201_CREATED)
def create_gesture(
    payload: GestureCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = Gesture(
        user_id=current_user.id,
        name=payload.name.strip(),
        category=payload.category.strip().lower(),
        gesture_type=payload.gesture_type,
        original_message=payload.original_message.strip(),
        preferred_language=payload.preferred_language,
        voice_gender=payload.voice_gender,
        voice_name=payload.voice_name,
        speech_rate=payload.speech_rate,
        speech_volume=payload.speech_volume,
        confidence_threshold=payload.confidence_threshold,
        is_emergency=payload.is_emergency,
    )
    db.add(gesture)
    db.flush()

    tr = translate_text(
        db,
        text=gesture.original_message,
        target_language=gesture.preferred_language,
        source_language="en",
        gesture_id=gesture.id,
        offline_only=bool(current_user.settings and current_user.settings.offline_mode),
    )
    gesture.translated_message = tr["translated_text"]
    db.commit()
    db.refresh(gesture)
    return _to_gesture_out(gesture)


@router.get("", response_model=List[GestureOut])
def list_gestures(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    trained_only: bool = Query(default=False),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Gesture).filter(Gesture.user_id == current_user.id)
    if category and category != "all":
        query = query.filter(Gesture.category == category.lower())
    if trained_only:
        query = query.filter(Gesture.is_trained.is_(True))
    if q:
        like_term = f"%{q.strip()}%"
        query = query.filter(
            (Gesture.name.ilike(like_term)) | (Gesture.original_message.ilike(like_term))
        )
    gestures = query.order_by(Gesture.updated_at.desc()).offset(skip).limit(limit).all()
    return [_to_gesture_out(g) for g in gestures]


@router.get("/{gesture_id}", response_model=GestureDetailOut)
def get_gesture(
    gesture_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    base = _to_gesture_out(gesture)
    samples = [
        GestureSampleOut.model_validate(s)
        for s in sorted(gesture.training_samples, key=lambda item: item.sample_index)
    ]
    return GestureDetailOut(**base.model_dump(), training_samples=samples)


@router.put("/{gesture_id}", response_model=GestureOut)
def update_gesture(
    gesture_id: int,
    payload: GestureUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    needs_translation = False

    if payload.name is not None:
        gesture.name = payload.name.strip()
    if payload.category is not None:
        gesture.category = payload.category.strip().lower()
    if payload.gesture_type is not None:
        gesture.gesture_type = payload.gesture_type
    if payload.original_message is not None and payload.original_message.strip() != gesture.original_message:
        gesture.original_message = payload.original_message.strip()
        needs_translation = True
    if payload.preferred_language is not None and payload.preferred_language != gesture.preferred_language:
        gesture.preferred_language = payload.preferred_language
        needs_translation = True
    if payload.voice_gender is not None:
        gesture.voice_gender = payload.voice_gender
    if payload.voice_name is not None:
        gesture.voice_name = payload.voice_name
    if payload.speech_rate is not None:
        gesture.speech_rate = payload.speech_rate
    if payload.speech_volume is not None:
        gesture.speech_volume = payload.speech_volume
    if payload.confidence_threshold is not None:
        gesture.confidence_threshold = payload.confidence_threshold
    if payload.is_emergency is not None:
        gesture.is_emergency = payload.is_emergency

    if needs_translation:
        tr = translate_text(
            db,
            text=gesture.original_message,
            target_language=gesture.preferred_language,
            source_language="en",
            gesture_id=gesture.id,
            offline_only=bool(current_user.settings and current_user.settings.offline_mode),
        )
        gesture.translated_message = tr["translated_text"]

    db.commit()
    db.refresh(gesture)
    return _to_gesture_out(gesture)


@router.delete("/{gesture_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_gesture(
    gesture_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    db.delete(gesture)
    db.commit()
    return None


@router.post("/{gesture_id}/duplicate", response_model=GestureOut, status_code=status.HTTP_201_CREATED)
def duplicate_gesture(
    gesture_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    src = _get_user_gesture(db, current_user.id, gesture_id)
    clone = Gesture(
        user_id=current_user.id,
        name=f"{src.name} (Copy)",
        category=src.category,
        gesture_type=src.gesture_type,
        original_message=src.original_message,
        preferred_language=src.preferred_language,
        translated_message=src.translated_message,
        voice_gender=src.voice_gender,
        voice_name=src.voice_name,
        speech_rate=src.speech_rate,
        speech_volume=src.speech_volume,
        confidence_threshold=src.confidence_threshold,
        is_emergency=src.is_emergency,
        is_trained=src.is_trained,
        prototype_json=src.prototype_json,
        preview_svg=src.preview_svg,
    )
    db.add(clone)
    db.flush()

    for sample in src.training_samples:
        new_sample = GestureTrainingSample(
            gesture_id=clone.id,
            sample_index=sample.sample_index,
            condition_tag=sample.condition_tag,
            frame_count=sample.frame_count,
            duration_ms=sample.duration_ms,
            quality_score=sample.quality_score,
            feature_vector=sample.feature_vector,
        )
        db.add(new_sample)
        db.flush()
        for lm in sample.landmarks:
            db.add(
                GestureLandmark(
                    sample_id=new_sample.id,
                    frame_index=lm.frame_index,
                    timestamp_ms=lm.timestamp_ms,
                    hand_landmarks=lm.hand_landmarks,
                    pose_landmarks=lm.pose_landmarks,
                    handedness=lm.handedness,
                )
            )
    db.commit()
    db.refresh(clone)
    return _to_gesture_out(clone)


@router.post("/{gesture_id}/samples", response_model=GestureSampleOut, status_code=status.HTTP_201_CREATED)
def add_training_sample(
    gesture_id: int,
    payload: GestureSampleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    raw_frames = [frame.model_dump() for frame in payload.frames]
    processed = process_landmark_frames(raw_frames)
    if processed["hand_ratio"] < 0.15:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hand landmarks were missing in almost all frames. Please ensure your hand is clearly visible.",
        )

    next_index = len(gesture.training_samples) + 1
    sample = GestureTrainingSample(
        gesture_id=gesture.id,
        sample_index=next_index,
        condition_tag=payload.condition_tag,
        frame_count=processed["frame_count"],
        duration_ms=processed["duration_ms"],
        quality_score=processed["quality_score"],
        feature_vector=processed,
    )
    db.add(sample)
    db.flush()

    for idx, frame in enumerate(raw_frames):
        db.add(
            GestureLandmark(
                sample_id=sample.id,
                frame_index=idx,
                timestamp_ms=frame.get("timestamp_ms", idx * 33),
                hand_landmarks=frame.get("hand_landmarks", []),
                pose_landmarks=frame.get("pose_landmarks"),
                handedness=frame.get("handedness"),
            )
        )

    if not gesture.preview_svg:
        gesture.preview_svg = generate_hand_preview_svg(raw_frames)

    db.commit()
    db.refresh(sample)
    return GestureSampleOut.model_validate(sample)


@router.delete("/{gesture_id}/samples/{sample_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_training_sample(
    gesture_id: int,
    sample_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    sample = (
        db.query(GestureTrainingSample)
        .filter(GestureTrainingSample.id == sample_id, GestureTrainingSample.gesture_id == gesture.id)
        .first()
    )
    if not sample:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample not found.")
    db.delete(sample)
    db.commit()
    return None


@router.post("/{gesture_id}/train", response_model=GestureOut)
def train_gesture(
    gesture_id: int,
    _payload: GestureTrainRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    if not gesture.training_samples:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please record at least 1 gesture sample before training.",
        )

    prototype = build_gesture_prototype(gesture)
    gesture.prototype_json = prototype
    gesture.is_trained = True

    tr = translate_text(
        db,
        text=gesture.original_message,
        target_language=gesture.preferred_language,
        source_language="en",
        gesture_id=gesture.id,
        offline_only=bool(current_user.settings and current_user.settings.offline_mode),
    )
    gesture.translated_message = tr["translated_text"]

    db.commit()
    db.refresh(gesture)
    return _to_gesture_out(gesture)


@router.post("/{gesture_id}/test", response_model=GestureRecognizeResponse)
def test_single_gesture(
    gesture_id: int,
    payload: GestureTestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gesture = _get_user_gesture(db, current_user.id, gesture_id)
    if not gesture.is_trained or not gesture.prototype_json:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This gesture has not been trained yet.",
        )

    live_processed = process_landmark_frames([f.model_dump() for f in payload.frames])
    if live_processed["hand_ratio"] < 0.2:
        return GestureRecognizeResponse(
            recognized=False,
            status="low_quality",
            confidence=0.0,
            threshold_used=gesture.confidence_threshold,
            reason="Hand landmarks were not clearly visible during the test.",
        )

    conf, static_sim, temp_sim = score_gesture_against_prototype(live_processed, gesture)
    matched = conf >= gesture.confidence_threshold
    return GestureRecognizeResponse(
        recognized=matched,
        status="matched" if matched else "unknown",
        gesture_id=gesture.id if matched else None,
        gesture_name=gesture.name if matched else None,
        original_message=gesture.original_message if matched else None,
        translated_message=(gesture.translated_message or gesture.original_message) if matched else None,
        language=gesture.preferred_language if matched else None,
        voice_gender=gesture.voice_gender,
        voice_name=gesture.voice_name,
        speech_rate=gesture.speech_rate,
        speech_volume=gesture.speech_volume,
        confidence=conf,
        threshold_used=gesture.confidence_threshold,
        is_emergency=gesture.is_emergency,
        reason=(
            f"Test matched '{gesture.name}' ({round(conf * 100, 1)}% confidence)."
            if matched
            else f"Scored {round(conf * 100, 1)}% against '{gesture.name}', below {round(gesture.confidence_threshold * 100)}% threshold."
        ),
        candidates=[
            {
                "gesture_id": gesture.id,
                "gesture_name": gesture.name,
                "confidence": conf,
                "static_similarity": static_sim,
                "temporal_similarity": temp_sim,
            }
        ],
    )


@router.post("/recognize", response_model=GestureRecognizeResponse)
def recognize_gesture(
    payload: GestureRecognizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gestures = db.query(Gesture).filter(Gesture.user_id == current_user.id).all()
    threshold_override = payload.confidence_threshold
    if threshold_override is None and current_user.settings:
        threshold_override = None  # Use each gesture's own calibrated threshold by default

    result = recognize_gesture_sequence(
        [f.model_dump() for f in payload.frames],
        gestures,
        override_threshold=threshold_override,
    )

    if not result["recognized"]:
        return GestureRecognizeResponse(
            recognized=False,
            status=result["status"],
            confidence=result["confidence"],
            threshold_used=result["threshold_used"],
            reason=result["reason"],
            candidates=result["candidates"],
        )

    matched_gesture: Gesture = result["gesture"]
    target_lang = payload.preferred_language or matched_gesture.preferred_language
    offline = bool(current_user.settings and current_user.settings.offline_mode)

    if target_lang == matched_gesture.preferred_language and matched_gesture.translated_message:
        translated_msg = matched_gesture.translated_message
    else:
        tr = translate_text(
            db,
            text=matched_gesture.original_message,
            target_language=target_lang,
            source_language="en",
            gesture_id=matched_gesture.id,
            offline_only=offline,
        )
        translated_msg = tr["translated_text"]

    matched_gesture.usage_count += 1
    matched_gesture.last_used_at = datetime.now(timezone.utc)

    if payload.log_history:
        db.add(
            CommunicationHistory(
                user_id=current_user.id,
                gesture_id=matched_gesture.id,
                mode="emergency" if matched_gesture.is_emergency else "gesture",
                recognized_gesture_name=matched_gesture.name,
                original_message=matched_gesture.original_message,
                translated_message=translated_msg,
                language=target_lang,
                confidence=result["confidence"],
                was_spoken=True,
            )
        )

    db.commit()

    return GestureRecognizeResponse(
        recognized=True,
        status="matched",
        gesture_id=matched_gesture.id,
        gesture_name=matched_gesture.name,
        original_message=matched_gesture.original_message,
        translated_message=translated_msg,
        language=target_lang,
        voice_gender=matched_gesture.voice_gender,
        voice_name=matched_gesture.voice_name,
        speech_rate=matched_gesture.speech_rate,
        speech_volume=matched_gesture.speech_volume,
        confidence=result["confidence"],
        threshold_used=result["threshold_used"],
        is_emergency=matched_gesture.is_emergency,
        reason=result["reason"],
        candidates=result["candidates"],
    )


@router.post("/feedback", status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.predicted_gesture_id:
        pred = (
            db.query(Gesture)
            .filter(Gesture.id == payload.predicted_gesture_id, Gesture.user_id == current_user.id)
            .first()
        )
        if pred:
            if payload.is_correct:
                pred.correct_count += 1
            else:
                pred.incorrect_count += 1

    if not payload.is_correct and payload.expected_gesture_id:
        exp = (
            db.query(Gesture)
            .filter(Gesture.id == payload.expected_gesture_id, Gesture.user_id == current_user.id)
            .first()
        )
        if exp:
            exp.usage_count += 1

    report = FeedbackReport(
        user_id=current_user.id,
        predicted_gesture_id=payload.predicted_gesture_id,
        expected_gesture_id=payload.expected_gesture_id,
        confidence_score=payload.confidence_score,
        is_correct=payload.is_correct,
        notes=payload.notes,
    )
    db.add(report)
    db.commit()
    return {"message": "Feedback recorded to help calibrate recognition."}
