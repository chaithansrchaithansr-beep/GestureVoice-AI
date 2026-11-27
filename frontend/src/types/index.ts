export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface LandmarkFrame {
  timestamp_ms: number;
  hand_landmarks: LandmarkPoint[][];
  pose_landmarks?: LandmarkPoint[] | null;
  handedness?: string | null;
}

export interface UserProfile {
  display_name: string;
  bio?: string | null;
  avatar_url?: string | null;
  preferred_language: string;
  accessibility_needs?: string | null;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
  profile?: UserProfile | null;
}

export interface UserSettings {
  preferred_language: string;
  preferred_voice_gender: string;
  preferred_voice_name?: string | null;
  speech_rate: number;
  speech_volume: number;
  confidence_threshold: number;
  cooldown_seconds: number;
  mirror_camera: boolean;
  enable_pose_tracking: boolean;
  cloud_processing_consent: boolean;
  store_raw_video: boolean;
  theme_mode: string;
  accessibility_mode: boolean;
  high_contrast: boolean;
  large_controls: boolean;
  offline_mode: boolean;
  family_mode_enabled: boolean;
  updated_at: string;
}

export interface GestureSample {
  id: number;
  sample_index: number;
  condition_tag: string;
  frame_count: number;
  duration_ms: number;
  quality_score: number;
  created_at: string;
}

export interface Gesture {
  id: number;
  user_id: number;
  name: string;
  category: string;
  gesture_type: "static" | "dynamic";
  original_message: string;
  preferred_language: string;
  translated_message?: string | null;
  voice_gender: string;
  voice_name?: string | null;
  speech_rate: number;
  speech_volume: number;
  confidence_threshold: number;
  is_emergency: boolean;
  is_trained: boolean;
  preview_svg?: string | null;
  usage_count: number;
  correct_count: number;
  incorrect_count: number;
  last_used_at?: string | null;
  created_at: string;
  updated_at: string;
  sample_count: number;
  accuracy_score?: number | null;
  prototype_json?: {
    mean_static?: number[];
    mean_compact?: number[][];
    sample_compact_seqs?: number[][][];
  } | null;
  training_samples?: GestureSample[];
}

export interface MatchCandidate {
  gesture_id: number;
  gesture_name: string;
  confidence: number;
  static_similarity: number;
  temporal_similarity: number;
}

export interface RecognitionResponse {
  recognized: boolean;
  status: "matched" | "unknown" | "no_trained_gestures" | "low_quality" | "empty_frames";
  gesture_id?: number | null;
  gesture_name?: string | null;
  original_message?: string | null;
  translated_message?: string | null;
  language?: string | null;
  voice_gender?: string | null;
  voice_name?: string | null;
  speech_rate: number;
  speech_volume: number;
  confidence: number;
  threshold_used: number;
  is_emergency: boolean;
  reason: string;
  candidates: MatchCandidate[];
}

export interface TranslationResult {
  source_text: string;
  source_language: string;
  target_language: string;
  translated_text: string;
  provider: string;
  cached: boolean;
  is_fallback_untranslated: boolean;
  warning?: string | null;
}

export interface CommunicationLog {
  id: number;
  gesture_id?: number | null;
  mode: "gesture" | "text" | "quick" | "emergency";
  recognized_gesture_name?: string | null;
  original_message: string;
  translated_message: string;
  language: string;
  confidence?: number | null;
  was_spoken: boolean;
  created_at: string;
}

export interface VoiceProfile {
  id: number;
  profile_name: string;
  language: string;
  voice_gender: string;
  voice_name?: string | null;
  speech_rate: number;
  speech_volume: number;
  speech_pitch: number;
  is_default: boolean;
  created_at: string;
}

export interface EmergencyContact {
  id: number;
  name: string;
  relationship_label: string;
  phone_number: string;
  email?: string | null;
  is_primary: boolean;
  notes?: string | null;
  created_at: string;
}

export interface LanguageOption {
  code: string;
  name: string;
  native_name: string;
  bcp47: string;
}
