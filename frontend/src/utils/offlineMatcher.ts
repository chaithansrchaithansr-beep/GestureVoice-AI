import { Gesture, LandmarkFrame, LandmarkPoint, RecognitionResponse } from "../types";

const TEMPORAL_STEPS = 16;
const FEATURE_DIM = 84;

function dist3(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function extractFrameFeatures(frame: LandmarkFrame): { vec: number[]; hasHand: boolean } {
  const vec = new Array<number>(FEATURE_DIM).fill(0);
  const hand = frame.hand_landmarks?.[0];
  const hasHand = Boolean(hand && hand.length >= 21);

  if (hasHand && hand) {
    const pts: [number, number, number][] = hand.slice(0, 21).map((p: LandmarkPoint) => [p.x, p.y, p.z ?? 0]);
    const wrist = pts[0];
    const centered: [number, number, number][] = pts.map((p) => [
      p[0] - wrist[0],
      p[1] - wrist[1],
      p[2] - wrist[2],
    ]);
    let palmScale = Math.hypot(centered[9][0], centered[9][1], centered[9][2]);
    if (palmScale < 1e-4) {
      palmScale = Math.max(...centered.map((c) => Math.hypot(c[0], c[1], c[2])), 1e-4);
    }
    const norm = centered.map((c) => [c[0] / palmScale, c[1] / palmScale, c[2] / palmScale] as [number, number, number]);
    for (let i = 0; i < 21; i++) {
      vec[i * 3] = norm[i][0];
      vec[i * 3 + 1] = norm[i][1];
      vec[i * 3 + 2] = norm[i][2];
    }
    const pairs: [number, number][] = [[4, 2], [8, 5], [12, 9], [16, 13], [20, 17]];
    pairs.forEach(([tip, mcp], idx) => {
      const tipDist = Math.hypot(norm[tip][0], norm[tip][1], norm[tip][2]);
      const mcpDist = Math.max(Math.hypot(norm[mcp][0], norm[mcp][1], norm[mcp][2]), 0.15);
      vec[63 + idx] = Math.min(tipDist / mcpDist, 4.0);
    });
    vec[68] = dist3(norm[4], norm[8]);
    vec[69] = dist3(norm[8], norm[12]);
    vec[70] = dist3(norm[12], norm[16]);
    vec[71] = dist3(norm[16], norm[20]);
  }

  if (frame.pose_landmarks && frame.pose_landmarks.length >= 17) {
    const sel = [11, 12, 13, 14, 15, 16].map((i) => frame.pose_landmarks![i]);
    const midX = (sel[0].x + sel[1].x) * 0.5;
    const midY = (sel[0].y + sel[1].y) * 0.5;
    const width = Math.max(Math.hypot(sel[0].x - sel[1].x, sel[0].y - sel[1].y), 1e-4);
    sel.forEach((p, i) => {
      vec[72 + i * 2] = (p.x - midX) / width;
      vec[72 + i * 2 + 1] = (p.y - midY) / width;
    });
  }

  return { vec, hasHand };
}

function compactDescriptor(v: number[]): number[] {
  const out = v.slice(63, 72);
  for (const idx of [4, 8, 12, 16, 20]) {
    out.push(v[idx * 3], v[idx * 3 + 1], v[idx * 3 + 2]);
  }
  return out;
}

function resample(seq: number[][]): number[][] {
  const n = seq.length;
  if (n === TEMPORAL_STEPS) return seq;
  const dim = seq[0].length;
  if (n === 1) return Array.from({ length: TEMPORAL_STEPS }, () => [...seq[0]]);
  const out: number[][] = [];
  for (let t = 0; t < TEMPORAL_STEPS; t++) {
    const pos = (t / (TEMPORAL_STEPS - 1)) * (n - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(n - 1, lo + 1);
    const frac = pos - lo;
    const row = new Array<number>(dim);
    for (let d = 0; d < dim; d++) {
      row[d] = seq[lo][d] * (1 - frac) + seq[hi][d] * frac;
    }
    out.push(row);
  }
  return out;
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (denom < 1e-6) return 0;
  return Math.max(0, Math.min(1, (dot / denom + 1) * 0.5));
}

function dtwSim(a: number[][], b: number[][]): number {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity));
  dp[0][0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let sq = 0;
      for (let d = 0; d < a[i - 1].length; d++) {
        const diff = a[i - 1][d] - b[j - 1][d];
        sq += diff * diff;
      }
      const cost = Math.sqrt(sq);
      dp[i][j] = cost + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  const avg = (dp[n][m] / (n + m)) * 2;
  return Math.exp(-0.28 * avg);
}

export function recognizeGestureOffline(
  frames: LandmarkFrame[],
  gestures: Gesture[],
  overrideThreshold?: number
): RecognitionResponse {
  const trained = gestures.filter((g) => g.is_trained && g.prototype_json?.mean_static && g.prototype_json?.mean_compact);
  if (trained.length === 0) {
    return {
      recognized: false,
      status: "no_trained_gestures",
      confidence: 0,
      threshold_used: overrideThreshold ?? 0.72,
      speech_rate: 1,
      speech_volume: 1,
      is_emergency: false,
      reason: "No trained gestures cached offline yet.",
      candidates: [],
    };
  }

  let validHands = 0;
  const seq = frames.map((f) => {
    const res = extractFrameFeatures(f);
    if (res.hasHand) validHands++;
    return res.vec;
  });

  if (validHands / Math.max(frames.length, 1) < 0.2) {
    return {
      recognized: false,
      status: "low_quality",
      confidence: 0,
      threshold_used: overrideThreshold ?? 0.72,
      speech_rate: 1,
      speech_volume: 1,
      is_emergency: false,
      reason: "Hand landmarks were not clearly visible.",
      candidates: [],
    };
  }

  const resampled = resample(seq);
  const compactSeq = resampled.map(compactDescriptor);
  const staticMean = new Array<number>(FEATURE_DIM).fill(0);
  for (const row of resampled) {
    for (let d = 0; d < FEATURE_DIM; d++) staticMean[d] += row[d] / resampled.length;
  }

  const scored = trained.map((g) => {
    const protoStatic = g.prototype_json!.mean_static!;
    const protoCompact = g.prototype_json!.mean_compact!;
    const cos = cosineSim(staticMean, protoStatic);
    let sq = 0;
    for (let d = 0; d < 72; d++) {
      const diff = staticMean[d] - protoStatic[d];
      sq += diff * diff;
    }
    const euclidSim = Math.exp(-0.16 * Math.sqrt(sq));
    const staticSim = 0.55 * cos + 0.45 * euclidSim;

    let bestEx = dtwSim(compactSeq, protoCompact);
    for (const ex of g.prototype_json?.sample_compact_seqs ?? []) {
      bestEx = Math.max(bestEx, dtwSim(compactSeq, ex));
    }
    const tempSim = 0.45 * dtwSim(compactSeq, protoCompact) + 0.55 * bestEx;
    const conf = g.gesture_type === "static" ? 0.72 * staticSim + 0.28 * tempSim : 0.42 * staticSim + 0.58 * tempSim;

    return {
      gesture: g,
      confidence: Math.round(Math.min(0.99, Math.max(0, conf)) * 10000) / 10000,
      static_similarity: Math.round(staticSim * 10000) / 10000,
      temporal_similarity: Math.round(tempSim * 10000) / 10000,
    };
  });

  scored.sort((a, b) => b.confidence - a.confidence);
  const top = scored[0];
  const threshold = overrideThreshold ?? top.gesture.confidence_threshold;
  const matched = top.confidence >= threshold;

  return {
    recognized: matched,
    status: matched ? "matched" : "unknown",
    gesture_id: matched ? top.gesture.id : null,
    gesture_name: matched ? top.gesture.name : null,
    original_message: matched ? top.gesture.original_message : null,
    translated_message: matched ? (top.gesture.translated_message || top.gesture.original_message) : null,
    language: matched ? top.gesture.preferred_language : null,
    voice_gender: top.gesture.voice_gender,
    voice_name: top.gesture.voice_name,
    speech_rate: top.gesture.speech_rate,
    speech_volume: top.gesture.speech_volume,
    confidence: top.confidence,
    threshold_used: threshold,
    is_emergency: top.gesture.is_emergency,
    reason: matched
      ? `Offline recognition matched '${top.gesture.name}' (${Math.round(top.confidence * 100)}%).`
      : `Unknown Gesture (offline) — closest '${top.gesture.name}' (${Math.round(top.confidence * 100)}%).`,
    candidates: scored.slice(0, 3).map((s) => ({
      gesture_id: s.gesture.id,
      gesture_name: s.gesture.name,
      confidence: s.confidence,
      static_similarity: s.static_similarity,
      temporal_similarity: s.temporal_similarity,
    })),
  };
}
