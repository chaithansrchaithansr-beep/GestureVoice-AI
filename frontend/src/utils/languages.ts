import { LanguageOption } from "../types";

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", name: "English", native_name: "English", bcp47: "en-US" },
  { code: "kn", name: "Kannada", native_name: "ಕನ್ನಡ", bcp47: "kn-IN" },
  { code: "hi", name: "Hindi", native_name: "हिन्दी", bcp47: "hi-IN" },
  { code: "te", name: "Telugu", native_name: "తెలుగు", bcp47: "te-IN" },
  { code: "ta", name: "Tamil", native_name: "தமிழ்", bcp47: "ta-IN" },
  { code: "ml", name: "Malayalam", native_name: "മലയാളം", bcp47: "ml-IN" },
  { code: "mr", name: "Marathi", native_name: "मराठी", bcp47: "mr-IN" },
  { code: "bn", name: "Bengali", native_name: "বাংলা", bcp47: "bn-IN" },
  { code: "gu", name: "Gujarati", native_name: "ગુજરાતી", bcp47: "gu-IN" },
  { code: "pa", name: "Punjabi", native_name: "ਪੰਜਾਬੀ", bcp47: "pa-IN" },
  { code: "ur", name: "Urdu", native_name: "اردو", bcp47: "ur-PK" },
  { code: "es", name: "Spanish", native_name: "Español", bcp47: "es-ES" },
  { code: "fr", name: "French", native_name: "Français", bcp47: "fr-FR" },
  { code: "de", name: "German", native_name: "Deutsch", bcp47: "de-DE" },
  { code: "ar", name: "Arabic", native_name: "العربية", bcp47: "ar-SA" },
  { code: "ja", name: "Japanese", native_name: "日本語", bcp47: "ja-JP" },
  { code: "zh", name: "Chinese", native_name: "中文", bcp47: "zh-CN" },
];

export function getLanguageMeta(code?: string | null): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0]
  );
}

export const GESTURE_CATEGORIES = [
  { id: "daily", label: "Daily Needs" },
  { id: "food", label: "Food & Water" },
  { id: "health", label: "Health & Care" },
  { id: "family", label: "Family" },
  { id: "emotions", label: "Emotions" },
  { id: "travel", label: "Travel" },
];

export const PRESET_PHRASES = [
  "I need help.",
  "I need water.",
  "I am hungry.",
  "I am thirsty.",
  "I am feeling uncomfortable.",
  "Please call my family.",
  "I need a doctor.",
  "Thank you.",
  "Yes.",
  "No.",
];
