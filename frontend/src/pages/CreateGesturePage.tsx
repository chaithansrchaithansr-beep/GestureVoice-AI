import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleDot,
  Flame,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { CameraLandmarkStage } from "../components/CameraLandmarkStage";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { useMediaPipeCamera } from "../hooks/useMediaPipeCamera";
import { api, ApiError } from "../services/api";
import { Gesture, LandmarkFrame, RecognitionResponse, TranslationResult } from "../types";
import { GESTURE_CATEGORIES, SUPPORTED_LANGUAGES } from "../utils/languages";
import { getAvailableBrowserVoices, speakMessage } from "../utils/speech";

const SAMPLE_CONDITIONS = [
  "Standard center pose",
  "Slightly closer / further distance",
  "Slightly faster or slower movement",
  "Alternate angle / lighting",
];

interface LocalRecordedSample {
  conditionTag: string;
  frames: LandmarkFrame[];
}

export const CreateGesturePage: React.FC = () => {
  const { settings, refreshGestures } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const retrainId = searchParams.get("retrain");
  const templateName = searchParams.get("templateName");
  const templateMsg = searchParams.get("templateMsg");
  const templateCat = searchParams.get("templateCat");

  const [step, setStep] = useState(1);
  // Step 1
  const [name, setName] = useState(templateName || "");
  const [category, setCategory] = useState(templateCat || "daily");
  const [gestureType, setGestureType] = useState<"static" | "dynamic">("dynamic");
  const [isEmergency, setIsEmergency] = useState(false);

  // Step 2 & 3 Recording
  const [samples, setSamples] = useState<LocalRecordedSample[]>([]);
  const [existingSampleCount, setExistingSampleCount] = useState(0);
  const [conditionTag, setConditionTag] = useState(SAMPLE_CONDITIONS[0]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [useCountdown, setUseCountdown] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const recordingBufferRef = useRef<LandmarkFrame[]>([]);

  // Step 4 Meaning
  const [meaning, setMeaning] = useState(templateMsg || "");

  // Step 5 Language
  const [language, setLanguage] = useState(settings?.preferred_language || "en");
  const [translatedPreview, setTranslatedPreview] = useState<TranslationResult | null>(null);
  const [translating, setTranslating] = useState(false);

  // Step 6 Voice
  const [voiceGender, setVoiceGender] = useState(settings?.preferred_voice_gender || "female");
  const [voiceName, setVoiceName] = useState(settings?.preferred_voice_name || "");
  const [speechRate, setSpeechRate] = useState(settings?.speech_rate ?? 1.0);
  const [speechVolume, setSpeechVolume] = useState(settings?.speech_volume ?? 1.0);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.72);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [neuralVoices, setNeuralVoices] = useState<{
    male: { id: string; label: string }[];
    female: { id: string; label: string }[];
  }>({ male: [], female: [] });

  // Step 7 Save & Test
  const [saving, setSaving] = useState(false);
  const [savedGesture, setSavedGesture] = useState<Gesture | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<RecognitionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFrame = useCallback(
    (frame: LandmarkFrame) => {
      if (!isRecording) return;
      if (frame.hand_landmarks.length > 0) {
        recordingBufferRef.current.push(frame);
      }
    },
    [isRecording]
  );

  const camera = useMediaPipeCamera({
    enablePose: settings?.enable_pose_tracking ?? true,
    mirror: settings?.mirror_camera ?? true,
    onFrame: handleFrame,
  });

  useEffect(() => {
    const loadVoices = () => setBrowserVoices(getAvailableBrowserVoices(language));
    loadVoices();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    api
      .get<Record<string, { male: { id: string; label: string }[]; female: { id: string; label: string }[] }>>(
        `/speech/voices?language=${encodeURIComponent(language)}`
      )
      .then((res) => setNeuralVoices(res[language] || { male: [], female: [] }))
      .catch(() => setNeuralVoices({ male: [], female: [] }));
  }, [language]);

  useEffect(() => {
    if (!retrainId) return;
    api
      .get<Gesture>(`/gestures/${retrainId}`)
      .then((g) => {
        setSavedGesture(g);
        setName(g.name);
        setCategory(g.category);
        setGestureType(g.gesture_type);
        setIsEmergency(g.is_emergency);
        setMeaning(g.original_message);
        setLanguage(g.preferred_language);
        setVoiceGender(g.voice_gender);
        setVoiceName(g.voice_name || "");
        setSpeechRate(g.speech_rate);
        setSpeechVolume(g.speech_volume);
        setConfidenceThreshold(g.confidence_threshold);
        setExistingSampleCount(g.sample_count);
        setStep(2);
      })
      .catch(() => setError("Could not load gesture for retraining."));
  }, [retrainId]);

  const beginCaptureLoop = () => {
    recordingBufferRef.current = [];
    setIsRecording(true);
    setRecordProgress(0);

    const durationMs = gestureType === "static" ? 1500 : 2300;
    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setRecordProgress(pct);

      if (elapsed >= durationMs) {
        clearInterval(timer);
        setIsRecording(false);
        const captured = [...recordingBufferRef.current];
        if (captured.length < 3) {
          setError(
            "Too few hand landmark frames captured. Keep your hand visible inside the frame and try again."
          );
          return;
        }
        setSamples((prev) => {
          const next = [...prev, { conditionTag, frames: captured }];
          const nextCond = SAMPLE_CONDITIONS[next.length % SAMPLE_CONDITIONS.length];
          setConditionTag(nextCond);
          return next;
        });
      }
    }, 60);
  };

  const startRecordingSample = () => {
    if (!camera.cameraActive) {
      setError("Please start your camera first.");
      return;
    }
    setError(null);
    if (!useCountdown) {
      beginCaptureLoop();
      return;
    }
    let count = 3;
    setCountdown(count);
    const cdTimer = window.setInterval(() => {
      count -= 1;
      if (count <= 0) {
        clearInterval(cdTimer);
        setCountdown(null);
        beginCaptureLoop();
      } else {
        setCountdown(count);
      }
    }, 800);
  };

  const previewTranslation = async (targetLang = language) => {
    if (!meaning.trim()) return;
    setTranslating(true);
    try {
      const res = await api.post<TranslationResult>("/translate", {
        text: meaning.trim(),
        source_language: "en",
        target_language: targetLang,
      });
      setTranslatedPreview(res);
    } catch {
      setTranslatedPreview(null);
    } finally {
      setTranslating(false);
    }
  };

  const handleTestVoice = async () => {
    const textToSpeak = translatedPreview?.translated_text || meaning || "Testing your voice settings.";
    try {
      const speech = await api.post<{
        mode: string;
        audio_base64?: string;
        mime_type?: string;
        text: string;
      }>("/speech/generate", {
        text: textToSpeak,
        language,
        voice_gender: voiceGender,
        voice_name: voiceName || undefined,
        speech_rate: speechRate,
        speech_volume: speechVolume,
      });
      speakMessage({
        text: textToSpeak,
        language,
        voiceGender,
        voiceName: voiceName || null,
        rate: speechRate,
        volume: speechVolume,
        serverAudioBase64: speech.audio_base64,
        serverMimeType: speech.mime_type,
      });
    } catch {
      speakMessage({
        text: textToSpeak,
        language,
        voiceGender,
        voiceName: voiceName || null,
        rate: speechRate,
        volume: speechVolume,
      });
    }
  };

  const handleSaveAndTrain = async () => {
    if (!name.trim() || !meaning.trim()) {
      setError("Gesture name and assigned meaning are required.");
      return;
    }
    if (samples.length + existingSampleCount === 0) {
      setError("Please record at least 1 gesture sample (3+ recommended) before saving.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let targetGesture = savedGesture;
      if (!targetGesture) {
        targetGesture = await api.post<Gesture>("/gestures", {
          name: name.trim(),
          category,
          gesture_type: gestureType,
          original_message: meaning.trim(),
          preferred_language: language,
          voice_gender: voiceGender,
          voice_name: voiceName || null,
          speech_rate: speechRate,
          speech_volume: speechVolume,
          confidence_threshold: confidenceThreshold,
          is_emergency: isEmergency,
        });
      } else {
        targetGesture = await api.put<Gesture>(`/gestures/${targetGesture.id}`, {
          name: name.trim(),
          category,
          gesture_type: gestureType,
          original_message: meaning.trim(),
          preferred_language: language,
          voice_gender: voiceGender,
          voice_name: voiceName || null,
          speech_rate: speechRate,
          speech_volume: speechVolume,
          confidence_threshold: confidenceThreshold,
          is_emergency: isEmergency,
        });
      }

      for (const sample of samples) {
        await api.post(`/gestures/${targetGesture.id}/samples`, {
          condition_tag: sample.conditionTag,
          frames: sample.frames,
        });
      }

      const trained = await api.post<Gesture>(`/gestures/${targetGesture.id}/train`, {
        recompute_from_samples: true,
      });

      setSavedGesture(trained);
      setSamples([]);
      setExistingSampleCount(trained.sample_count);
      await refreshGestures();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save and train gesture.");
    } finally {
      setSaving(false);
    }
  };

  const handleImmediateTest = async () => {
    if (!savedGesture || !camera.cameraActive) {
      setError("Start the camera and save/train the gesture first to test it.");
      return;
    }
    setError(null);
    setTesting(true);
    setTestResult(null);
    recordingBufferRef.current = [];
    setIsRecording(true);

    window.setTimeout(async () => {
      setIsRecording(false);
      const frames = [...recordingBufferRef.current];
      if (frames.length < 2) {
        setTesting(false);
        setError("No hand landmarks detected during test. Hold your hand clearly in view.");
        return;
      }
      try {
        const res = await api.post<RecognitionResponse>(`/gestures/${savedGesture.id}/test`, {
          frames,
        });
        setTestResult(res);
        if (res.recognized && res.translated_message) {
          const langCode = res.language || language;
          try {
            const speech = await api.post<{ audio_base64?: string; mime_type?: string }>(
              "/speech/generate",
              {
                text: res.translated_message,
                language: langCode,
                voice_gender: voiceGender,
                speech_rate: speechRate,
                speech_volume: speechVolume,
              }
            );
            speakMessage({
              text: res.translated_message,
              language: langCode,
              voiceGender,
              voiceName: voiceName || null,
              rate: speechRate,
              volume: speechVolume,
              serverAudioBase64: speech.audio_base64,
              serverMimeType: speech.mime_type,
            });
          } catch {
            speakMessage({
              text: res.translated_message,
              language: langCode,
              voiceGender,
              voiceName: voiceName || null,
              rate: speechRate,
              volume: speechVolume,
            });
          }
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Test recognition failed.");
      } finally {
        setTesting(false);
      }
    }, 1800);
  };

  const STEP_TITLES = [
    "1. Name",
    "2. Camera",
    "3. Record",
    "4. Meaning",
    "5. Language",
    "6. Voice",
    "7. Save & Test",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {retrainId ? `Retrain Gesture: ${name}` : "Personal Gesture Training Studio"}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Teach GESTUREVOICE AI your own static or movement gesture in 7 guided steps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/library")}
          className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white"
        >
          Back to Library
        </button>
      </div>

      {/* 7-step progress indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {STEP_TITLES.map((label, index) => {
          const num = index + 1;
          const active = step === num;
          const done = step > num;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(num)}
              className={`px-3 py-2.5 rounded-xl text-xs font-semibold border text-left transition ${
                active
                  ? "bg-sky-500/20 border-sky-400/60 text-sky-200"
                  : done
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Enter Gesture Name & Type */}
      {step === 1 && (
        <GlassCard className="space-y-5 max-w-3xl">
          <h2 className="text-lg font-bold text-white">Step 1: Name Your Gesture</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Gesture Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Water Request"
                className="w-full px-4 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm"
              >
                {GESTURE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Gesture Motion Style
              </label>
              <select
                value={gestureType}
                onChange={(e) => setGestureType(e.target.value as "static" | "dynamic")}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm"
              >
                <option value="dynamic">Dynamic Movement Gesture (Temporal sequence)</option>
                <option value="static">Static Hand Pose (Held shape)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 cursor-pointer">
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
              className="w-4 h-4 accent-rose-500"
            />
            <div>
              <p className="text-sm font-semibold text-rose-200 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-rose-400" /> Mark as Emergency SOS Gesture
              </p>
              <p className="text-xs text-rose-200/70">
                Highlights alerts in Emergency style when recognized in Live Communication.
              </p>
            </div>
          </label>
        </GlassCard>
      )}

      {/* Step 2 & Step 3: Camera & Multi-Sample Recording */}
      {(step === 2 || step === 3) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <CameraLandmarkStage
              videoRef={camera.videoRef}
              canvasRef={camera.canvasRef}
              permission={camera.permission}
              cameraActive={camera.cameraActive}
              modelsReady={camera.modelsReady}
              modelError={camera.modelError}
              handDetected={camera.handDetected}
              poseDetected={camera.poseDetected}
              fps={camera.fps}
              mirror={settings?.mirror_camera ?? true}
              onStartCamera={camera.startCamera}
              onStopCamera={camera.stopCamera}
              overlayBadge={
                countdown !== null ? (
                  <span className="px-3.5 py-1 rounded-full bg-amber-500/90 text-slate-950 text-xs font-extrabold animate-bounce">
                    Get Ready: {countdown}
                  </span>
                ) : isRecording ? (
                  <span className="px-3 py-1 rounded-full bg-rose-500/90 text-white text-xs font-bold flex items-center gap-1.5 animate-pulse">
                    <CircleDot className="w-3.5 h-3.5" /> Recording {recordProgress}%
                  </span>
                ) : null
              }
            />
          </div>

          <GlassCard className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">
                {step === 2 ? "Step 2: Position & Verify Landmarks" : "Step 3: Record Multiple Samples"}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Record 3–5 variations across different distances, angles, speeds, and lighting so
                normalized temporal matching stays accurate in real life.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Variation Condition
                </label>
                <select
                  value={conditionTag}
                  onChange={(e) => setConditionTag(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
                >
                  {SAMPLE_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCountdown}
                  onChange={(e) => setUseCountdown(e.target.checked)}
                  className="accent-sky-400"
                />
                3-second get-ready countdown before capture
              </label>

              <button
                type="button"
                onClick={startRecordingSample}
                disabled={isRecording || countdown !== null || !camera.cameraActive}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-500 to-violet-600 hover:brightness-110 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
              >
                <CircleDot className="w-4 h-4" />
                {countdown !== null
                  ? `Starting in ${countdown}...`
                  : isRecording
                  ? `Capturing (${recordProgress}%)...`
                  : "Record Gesture Sample"}
              </button>

              {isRecording && (
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-rose-400 transition-all"
                    style={{ width: `${recordProgress}%` }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">
                  Recorded Samples ({samples.length + existingSampleCount})
                </span>
                <span className="text-sky-400">3+ recommended</span>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {existingSampleCount > 0 && (
                  <p className="text-xs text-emerald-300">
                    +{existingSampleCount} existing saved sample(s) loaded.
                  </p>
                )}
                {samples.map((s, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-200 truncate">
                      #{idx + 1} • {s.conditionTag} ({s.frames.length} frames)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSamples((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-400 hover:text-rose-300 ml-2"
                      aria-label={`Delete sample ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Step 4: Assign Meaning */}
      {step === 4 && (
        <GlassCard className="max-w-2xl space-y-4">
          <h2 className="text-lg font-bold text-white">Step 4: Assign Spoken Meaning</h2>
          <p className="text-sm text-slate-400">
            Enter the exact message the AI should speak when you perform{" "}
            <strong className="text-sky-300">{name || "this gesture"}</strong>.
          </p>
          <textarea
            rows={3}
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            placeholder="e.g., I need water."
            className="w-full px-4 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-base"
          />
          <div className="flex flex-wrap gap-2">
            {["I need water.", "I need help.", "I am hungry.", "Please call my family."].map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMeaning(preset)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:border-sky-400/50"
                >
                  {preset}
                </button>
              )
            )}
          </div>
        </GlassCard>
      )}

      {/* Step 5: Select Output Language */}
      {step === 5 && (
        <GlassCard className="max-w-3xl space-y-4">
          <h2 className="text-lg font-bold text-white">Step 5: Select Output Language</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  setLanguage(lang.code);
                  void previewTranslation(lang.code);
                }}
                className={`p-3 rounded-xl border text-left transition ${
                  language === lang.code
                    ? "bg-sky-500/20 border-sky-400/60 text-white"
                    : "bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600"
                }`}
              >
                <p className="text-sm font-bold">{lang.name}</p>
                <p className="text-xs text-slate-400">{lang.native_name}</p>
              </button>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400">Translation Preview</p>
              <p className="mt-1 text-base font-semibold text-white">
                {translating
                  ? "Translating..."
                  : translatedPreview?.translated_text || meaning || "Enter a message in Step 4"}
              </p>
              {translatedPreview?.warning && (
                <p className="mt-1 text-xs text-amber-300">{translatedPreview.warning}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void previewTranslation(language)}
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-xs font-semibold text-sky-200"
            >
              Refresh Translation
            </button>
          </div>
        </GlassCard>
      )}

      {/* Step 6: Voice Settings */}
      {step === 6 && (
        <GlassCard className="max-w-2xl space-y-5">
          <h2 className="text-lg font-bold text-white">Step 6: Configure Voice & Speech</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Voice Gender</label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-700">
                {(["female", "male"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setVoiceGender(g);
                      const first = (g === "male" ? neuralVoices.male : neuralVoices.female)[0];
                      setVoiceName(first?.id || "");
                    }}
                    className={`py-2 rounded-lg text-xs font-bold capitalize transition ${
                      voiceGender === g
                        ? "bg-gradient-to-r from-sky-500/30 to-violet-500/30 text-white border border-sky-400/50"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {g} Voice
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Neural & Regional Voice
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm"
              >
                <option value="">Auto-select best {voiceGender} voice</option>
                {(voiceGender === "male" ? neuralVoices.male : neuralVoices.female).map((nv) => (
                  <option key={nv.id} value={nv.id}>
                    {nv.label} (Neural MP3)
                  </option>
                ))}
                {browserVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Speech Speed: {speechRate.toFixed(2)}x
              </label>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.05"
                value={speechRate}
                onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Volume: {Math.round(speechVolume * 100)}%
              </label>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={speechVolume}
                onChange={(e) => setSpeechVolume(parseFloat(e.target.value))}
                className="w-full accent-violet-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Recognition Confidence Threshold: {Math.round(confidenceThreshold * 100)}%
              </label>
              <input
                type="range"
                min="0.5"
                max="0.92"
                step="0.02"
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleTestVoice()}
            className="px-5 py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-sm font-semibold inline-flex items-center gap-2 hover:bg-sky-500/30 transition"
          >
            <Volume2 className="w-4 h-4" /> Test Voice Output
          </button>
        </GlassCard>
      )}

      {/* Step 7: Save, Train & Immediate Test */}
      {step === 7 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <GlassCard className="space-y-4">
            <h2 className="text-lg font-bold text-white">Step 7: Save & Train Custom AI Model</h2>
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2 text-sm">
              <p>
                <span className="text-slate-400">Gesture:</span>{" "}
                <strong className="text-white">{name || "Unnamed"}</strong> ({gestureType})
              </p>
              <p>
                <span className="text-slate-400">Meaning:</span>{" "}
                <strong className="text-white">{meaning || "Not set"}</strong>
              </p>
              <p>
                <span className="text-slate-400">Samples Ready:</span>{" "}
                <strong className="text-sky-300">{samples.length + existingSampleCount}</strong>
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveAndTrain()}
              disabled={saving}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-900/40 hover:brightness-110 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving & Building Normalized Prototype..." : "Save & Train Gesture"}
            </button>

            {savedGesture && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4" /> Gesture Trained & Saved!
                </div>
                <p className="text-xs">
                  Translated Output: <strong>{savedGesture.translated_message}</strong>
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleImmediateTest()}
                    disabled={testing}
                    className="px-4 py-2 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {testing ? "Perform gesture now..." : "Test Gesture Live"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/live")}
                    className="px-4 py-2 rounded-lg bg-sky-500/25 border border-sky-400/40 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Go to Live Recognition
                  </button>
                </div>
              </div>
            )}

            {testResult && (
              <div
                className={`p-4 rounded-xl border text-sm ${
                  testResult.recognized
                    ? "bg-sky-500/15 border-sky-400/40 text-sky-100"
                    : "bg-amber-500/15 border-amber-400/40 text-amber-100"
                }`}
              >
                <p className="font-bold">
                  {testResult.recognized ? "Test Passed!" : "Needs Adjustment"} (
                  {Math.round(testResult.confidence * 100)}% confidence)
                </p>
                <p className="text-xs mt-1">{testResult.reason}</p>
                {!testResult.recognized && (
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-200 underline"
                  >
                    <RotateCcw className="w-3 h-3" /> Add more training samples
                  </button>
                )}
              </div>
            )}
          </GlassCard>

          <CameraLandmarkStage
            videoRef={camera.videoRef}
            canvasRef={camera.canvasRef}
            permission={camera.permission}
            cameraActive={camera.cameraActive}
            modelsReady={camera.modelsReady}
            modelError={camera.modelError}
            handDetected={camera.handDetected}
            poseDetected={camera.poseDetected}
            fps={camera.fps}
            mirror={settings?.mirror_camera ?? true}
            onStartCamera={camera.startCamera}
            onStopCamera={camera.stopCamera}
          />
        </div>
      )}

      {/* Wizard Navigation Controls */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold text-slate-200 disabled:opacity-40 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> Previous Step
        </button>

        {step < 7 && (
          <button
            type="button"
            onClick={() => {
              if (step === 4 && meaning.trim()) void previewTranslation(language);
              setStep((s) => Math.min(7, s + 1));
            }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            Next Step <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
