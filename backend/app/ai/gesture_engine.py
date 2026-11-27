from __future__ import annotations

from typing import Any, Sequence
import numpy as np

from app.ai.landmark_processor import (
    FEATURE_DIM,
    TEMPORAL_STEPS,
    cosine_similarity,
    dtw_similarity,
    process_landmark_frames,
)
from app.models.entities import Gesture


def build_gesture_prototype(gesture: Gesture) -> dict[str, Any]:
    """
    Aggregate all stored training samples for a gesture into a normalized
    static + temporal prototype suitable for fast, reliable matching.
    """
    samples = gesture.training_samples
    if not samples:
        raise ValueError("Cannot train a gesture without at least one recorded sample.")

    static_vecs = []
    compact_seqs = []
    wrist_travels = []

    for sample in samples:
        fv = sample.feature_vector
        if isinstance(fv, dict) and "static_mean" in fv and "compact_seq" in fv:
            static_vecs.append(np.array(fv["static_mean"], dtype=np.float32))
            compact_seqs.append(np.array(fv["compact_seq"], dtype=np.float32))
            wrist_travels.append(float(fv.get("wrist_travel", 0.0)))
        elif sample.landmarks:
            frames = [
                {
                    "timestamp_ms": lm.timestamp_ms,
                    "hand_landmarks": lm.hand_landmarks,
                    "pose_landmarks": lm.pose_landmarks,
                    "handedness": lm.handedness,
                }
                for lm in sorted(sample.landmarks, key=lambda item: item.frame_index)
            ]
            processed = process_landmark_frames(frames)
            sample.feature_vector = processed
            static_vecs.append(np.array(processed["static_mean"], dtype=np.float32))
            compact_seqs.append(np.array(processed["compact_seq"], dtype=np.float32))
            wrist_travels.append(float(processed["wrist_travel"]))

    if not static_vecs:
        raise ValueError("No valid landmark data found in training samples.")

    mean_static = np.mean(np.stack(static_vecs, axis=0), axis=0)
    mean_compact = np.mean(np.stack(compact_seqs, axis=0), axis=0)
    avg_travel = float(np.mean(wrist_travels)) if wrist_travels else 0.0

    # Keep up to 12 diverse sample trajectories for nearest-neighbor DTW resilience
    stored_compact = [seq.tolist() for seq in compact_seqs[:12]]

    return {
        "feature_dim": FEATURE_DIM,
        "temporal_steps": TEMPORAL_STEPS,
        "sample_count": len(static_vecs),
        "mean_static": mean_static.tolist(),
        "mean_compact": mean_compact.tolist(),
        "sample_compact_seqs": stored_compact,
        "avg_wrist_travel": round(avg_travel, 4),
    }


def score_gesture_against_prototype(
    live_processed: dict[str, Any],
    gesture: Gesture,
) -> tuple[float, float, float]:
    """
    Return (combined_confidence, static_similarity, temporal_similarity) in [0, 1].
    """
    proto = gesture.prototype_json or {}
    mean_static_raw = proto.get("mean_static")
    mean_compact_raw = proto.get("mean_compact")
    if not mean_static_raw or not mean_compact_raw:
        return 0.0, 0.0, 0.0

    live_static = np.array(live_processed["static_mean"], dtype=np.float32)
    live_compact = np.array(live_processed["compact_seq"], dtype=np.float32)

    proto_static = np.array(mean_static_raw, dtype=np.float32)
    proto_compact = np.array(mean_compact_raw, dtype=np.float32)

    # Cosine similarity on normalized 84-d hand+pose vector + exponential Euclidean check
    cos_sim = cosine_similarity(live_static, proto_static)
    euclid_dist = float(np.linalg.norm(live_static[:72] - proto_static[:72]))
    euclid_sim = float(np.exp(-0.16 * euclid_dist))
    static_sim = 0.55 * cos_sim + 0.45 * euclid_sim

    # Temporal DTW against mean prototype AND best recorded sample exemplar
    dtw_mean = dtw_similarity(live_compact, proto_compact)
    exemplars = proto.get("sample_compact_seqs") or []
    best_exemplar = dtw_mean
    for ex in exemplars:
        ex_arr = np.array(ex, dtype=np.float32)
        best_exemplar = max(best_exemplar, dtw_similarity(live_compact, ex_arr))
    temporal_sim = 0.45 * dtw_mean + 0.55 * best_exemplar

    if gesture.gesture_type == "static":
        combined = 0.72 * static_sim + 0.28 * temporal_sim
    else:
        combined = 0.42 * static_sim + 0.58 * temporal_sim

    return (
        round(float(max(0.0, min(0.99, combined))), 4),
        round(float(static_sim), 4),
        round(float(temporal_sim), 4),
    )


def recognize_gesture_sequence(
    frames: Sequence[Any],
    gestures: Sequence[Gesture],
    override_threshold: float | None = None,
) -> dict[str, Any]:
    """
    Evaluate a live sequence of landmark frames against all trained user gestures.
    """
    trained = [g for g in gestures if g.is_trained and g.prototype_json]
    if not trained:
        return {
            "recognized": False,
            "status": "no_trained_gestures",
            "confidence": 0.0,
            "threshold_used": override_threshold or 0.72,
            "reason": "No trained gestures found yet. Record and train at least one gesture first.",
            "candidates": [],
        }

    live_processed = process_landmark_frames(frames)
    if live_processed["hand_ratio"] < 0.2:
        return {
            "recognized": False,
            "status": "low_quality",
            "confidence": 0.0,
            "threshold_used": override_threshold or 0.72,
            "reason": "Hand landmarks were not clearly visible in the capture window.",
            "candidates": [],
        }

    scored = []
    for gesture in trained:
        conf, static_sim, temp_sim = score_gesture_against_prototype(live_processed, gesture)
        scored.append(
            {
                "gesture": gesture,
                "gesture_id": gesture.id,
                "gesture_name": gesture.name,
                "confidence": conf,
                "static_similarity": static_sim,
                "temporal_similarity": temp_sim,
            }
        )

    scored.sort(key=lambda x: x["confidence"], reverse=True)
    top = scored[0]
    top_gesture: Gesture = top["gesture"]
    threshold = override_threshold if override_threshold is not None else top_gesture.confidence_threshold

    candidates = [
        {
            "gesture_id": item["gesture_id"],
            "gesture_name": item["gesture_name"],
            "confidence": item["confidence"],
            "static_similarity": item["static_similarity"],
            "temporal_similarity": item["temporal_similarity"],
        }
        for item in scored[:3]
    ]

    if top["confidence"] >= threshold:
        return {
            "recognized": True,
            "status": "matched",
            "gesture": top_gesture,
            "confidence": top["confidence"],
            "threshold_used": threshold,
            "reason": f"Matched '{top_gesture.name}' at {round(top['confidence'] * 100, 1)}% confidence.",
            "candidates": candidates,
        }

    return {
        "recognized": False,
        "status": "unknown",
        "confidence": top["confidence"],
        "threshold_used": threshold,
        "reason": (
            f"Unknown Gesture — closest match '{top_gesture.name}' scored "
            f"{round(top['confidence'] * 100, 1)}%, below the {round(threshold * 100)}% threshold."
        ),
        "candidates": candidates,
    }
