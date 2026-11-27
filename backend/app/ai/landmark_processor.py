from __future__ import annotations

import math
from typing import Any, Iterable
import numpy as np


TEMPORAL_STEPS = 16
COMPACT_DIM = 24  # 5 finger curls + 4 finger spreads + 15 key normalized coords (wrist, thumb, index, middle, pinky tips)
FEATURE_DIM = 84  # 63 hand coords + 5 curls + 4 spreads + 12 upper-body pose coords

HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20),
    (0, 17),
]


def _pt_coords(pt: Any) -> tuple[float, float, float]:
    if isinstance(pt, dict):
        return float(pt.get("x", 0.0)), float(pt.get("y", 0.0)), float(pt.get("z", 0.0))
    return float(pt.x), float(pt.y), float(getattr(pt, "z", 0.0))


def extract_frame_features(frame: Any) -> tuple[np.ndarray, bool, tuple[float, float]]:
    """
    Convert a single LandmarkFrame into a translation-invariant and scale-invariant
    84-dim feature vector, plus (has_hand, wrist_xy).
    """
    hand_lists = frame.get("hand_landmarks", []) if isinstance(frame, dict) else frame.hand_landmarks
    pose_list = frame.get("pose_landmarks") if isinstance(frame, dict) else frame.pose_landmarks

    vec = np.zeros(FEATURE_DIM, dtype=np.float32)
    has_hand = bool(hand_lists and len(hand_lists) > 0 and len(hand_lists[0]) >= 21)
    wrist_xy = (0.5, 0.5)

    if has_hand:
        pts = np.array([_pt_coords(p) for p in hand_lists[0][:21]], dtype=np.float32)
        wrist_xy = (float(pts[0, 0]), float(pts[0, 1]))
        centered = pts - pts[0]
        palm_scale = float(np.linalg.norm(centered[9]))
        if palm_scale < 1e-4:
            palm_scale = float(np.max(np.linalg.norm(centered, axis=1)))
        palm_scale = max(palm_scale, 1e-4)
        norm_hand = centered / palm_scale
        vec[0:63] = norm_hand.flatten()

        # Finger curl ratios: tip distance / MCP distance
        tip_mcp_pairs = [(4, 2), (8, 5), (12, 9), (16, 13), (20, 17)]
        curls = []
        for tip_idx, mcp_idx in tip_mcp_pairs:
            tip_dist = float(np.linalg.norm(norm_hand[tip_idx]))
            mcp_dist = max(float(np.linalg.norm(norm_hand[mcp_idx])), 0.15)
            curls.append(min(tip_dist / mcp_dist, 4.0))
        vec[63:68] = np.array(curls, dtype=np.float32)

        # Adjacent fingertip spread distances
        spreads = [
            float(np.linalg.norm(norm_hand[4] - norm_hand[8])),
            float(np.linalg.norm(norm_hand[8] - norm_hand[12])),
            float(np.linalg.norm(norm_hand[12] - norm_hand[16])),
            float(np.linalg.norm(norm_hand[16] - norm_hand[20])),
        ]
        vec[68:72] = np.array(spreads, dtype=np.float32)

    if pose_list and len(pose_list) >= 17:
        # Upper-body shoulders (11,12), elbows (13,14), wrists (15,16)
        selected = [11, 12, 13, 14, 15, 16]
        pose_pts = np.array([_pt_coords(pose_list[i])[:2] for i in selected], dtype=np.float32)
        shoulder_mid = (pose_pts[0] + pose_pts[1]) * 0.5
        shoulder_width = max(float(np.linalg.norm(pose_pts[0] - pose_pts[1])), 1e-4)
        norm_pose = (pose_pts - shoulder_mid) / shoulder_width
        vec[72:84] = norm_pose.flatten()

    return vec, has_hand, wrist_xy


def compact_descriptor(frame_vec: np.ndarray) -> np.ndarray:
    """Extract a 24-dim compact descriptor for fast DTW temporal alignment."""
    # 5 curls (63:68) + 4 spreads (68:72) + 5 key hand tips (indices 4, 8, 12, 16, 20 -> 3*5=15 coords)
    curls_spreads = frame_vec[63:72]  # 9 floats
    key_indices = [4, 8, 12, 16, 20]
    key_coords = np.concatenate([frame_vec[idx * 3 : idx * 3 + 3] for idx in key_indices])  # 15 floats
    return np.concatenate([curls_spreads, key_coords]).astype(np.float32)


def resample_sequence(seq: np.ndarray, target_steps: int = TEMPORAL_STEPS) -> np.ndarray:
    """Linearly resample a (N, D) sequence to (target_steps, D) for speed-invariant matching."""
    n_frames, dim = seq.shape
    if n_frames == target_steps:
        return seq.copy()
    if n_frames == 1:
        return np.repeat(seq, target_steps, axis=0)
    old_x = np.linspace(0.0, 1.0, n_frames)
    new_x = np.linspace(0.0, 1.0, target_steps)
    out = np.empty((target_steps, dim), dtype=np.float32)
    for d in range(dim):
        out[:, d] = np.interp(new_x, old_x, seq[:, d])
    return out


def process_landmark_frames(frames: Iterable[Any]) -> dict[str, Any]:
    """
    Process a sequence of raw LandmarkFrames into normalized sequence features,
    summary static vector, temporal motion metrics, and sample quality score.
    """
    frame_list = list(frames)
    if not frame_list:
        raise ValueError("No landmark frames provided")

    features = []
    valid_hands = 0
    wrists = []
    timestamps = []

    for idx, frame in enumerate(frame_list):
        vec, has_hand, wrist_xy = extract_frame_features(frame)
        features.append(vec)
        if has_hand:
            valid_hands += 1
            wrists.append(wrist_xy)
        ts = frame.get("timestamp_ms", idx * 33) if isinstance(frame, dict) else getattr(frame, "timestamp_ms", idx * 33)
        timestamps.append(int(ts))

    seq = np.stack(features, axis=0)  # (N, 84)
    resampled = resample_sequence(seq, TEMPORAL_STEPS)  # (16, 84)
    compact_seq = np.stack([compact_descriptor(v) for v in resampled], axis=0)  # (16, 24)
    static_mean = np.mean(resampled, axis=0)

    wrist_travel = 0.0
    if len(wrists) >= 2:
        w_arr = np.array(wrists, dtype=np.float32)
        diffs = np.linalg.norm(np.diff(w_arr, axis=0), axis=1)
        wrist_travel = float(np.sum(diffs))

    hand_ratio = valid_hands / max(len(frame_list), 1)
    frame_factor = min(len(frame_list) / 10.0, 1.0)
    quality_score = round(float(0.75 * hand_ratio + 0.25 * frame_factor), 3)
    duration_ms = max(0, (timestamps[-1] - timestamps[0])) if len(timestamps) >= 2 else 0

    return {
        "static_mean": static_mean.tolist(),
        "resampled_seq": resampled.tolist(),
        "compact_seq": compact_seq.tolist(),
        "wrist_travel": round(wrist_travel, 4),
        "hand_ratio": round(hand_ratio, 3),
        "quality_score": quality_score,
        "frame_count": len(frame_list),
        "duration_ms": duration_ms,
    }


def generate_hand_preview_svg(frames: Iterable[Any]) -> str | None:
    """Create a clean neon SVG skeleton thumbnail from the middle valid hand frame."""
    frame_list = list(frames)
    candidate_pts = None
    mid = len(frame_list) // 2
    ordered = frame_list[mid:] + list(reversed(frame_list[:mid]))
    for frame in ordered:
        hand_lists = frame.get("hand_landmarks", []) if isinstance(frame, dict) else frame.hand_landmarks
        if hand_lists and len(hand_lists[0]) >= 21:
            candidate_pts = [_pt_coords(p) for p in hand_lists[0][:21]]
            break
    if not candidate_pts:
        return None

    xs = [p[0] for p in candidate_pts]
    ys = [p[1] for p in candidate_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    span = max(max_x - min_x, max_y - min_y, 0.05)

    def map_pt(p: tuple[float, float, float]) -> tuple[float, float]:
        nx = 18 + ((p[0] - min_x) / span) * 84
        ny = 14 + ((p[1] - min_y) / span) * 72
        return round(nx, 1), round(ny, 1)

    mapped = [map_pt(p) for p in candidate_pts]
    lines = "".join(
        f'<line x1="{mapped[a][0]}" y1="{mapped[a][1]}" x2="{mapped[b][0]}" y2="{mapped[b][1]}" '
        f'stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.85" />'
        for a, b in HAND_CONNECTIONS
    )
    dots = "".join(
        f'<circle cx="{x}" cy="{y}" r="{2.8 if idx in (0, 4, 8, 12, 16, 20) else 1.9}" '
        f'fill="{"#a78bfa" if idx in (4, 8, 12, 16, 20) else "#e0f2fe"}" />'
        for idx, (x, y) in enumerate(mapped)
    )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100" fill="none">'
        '<rect width="120" height="100" rx="12" fill="#070d1f" />'
        f"{lines}{dots}</svg>"
    )


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na < 1e-6 or nb < 1e-6:
        return 0.0
    sim = float(np.dot(a, b) / (na * nb))
    return max(0.0, min(1.0, (sim + 1.0) * 0.5))


def dtw_similarity(seq_a: np.ndarray, seq_b: np.ndarray, decay: float = 0.28) -> float:
    """
    Compute Dynamic Time Warping distance between two (T, D) compact sequences
    and convert normalized path distance into a [0, 1] confidence similarity.
    """
    n, m = len(seq_a), len(seq_b)
    if n == 0 or m == 0:
        return 0.0
    dtw = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
    dtw[0, 0] = 0.0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost = float(np.linalg.norm(seq_a[i - 1] - seq_b[j - 1]))
            dtw[i, j] = cost + min(dtw[i - 1, j], dtw[i, j - 1], dtw[i - 1, j - 1])
    avg_step_dist = float(dtw[n, m]) / float(n + m) * 2.0
    return float(math.exp(-decay * avg_step_dist))
