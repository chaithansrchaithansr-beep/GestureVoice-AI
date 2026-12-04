import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
  Repeat,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { AudioWaveform } from "../components/AudioWaveform";
import { CameraLandmarkStage } from "../components/CameraLandmarkStage";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { useMediaPipeCamera } from "../hooks/useMediaPipeCamera";
import { api } from "../services/api";
import { LandmarkFrame, RecognitionResponse } from "../types";
import { getLanguageMeta, SUPPORTED_LANGUAGES } from "../utils/languages";
import { recognizeGestureOffline } from "../utils/offlineMatcher";
import { speakMessage, stopSpeaking } from "../utils/speech";

interface BubbleMessage {
  id: string;
  gestureName: string;
  text: string;
  language: string;
  confidence: number;
  time: string;
}

export const LiveRecognitionPage: React.FC = () => {
  const { settings, gestures, refreshGestures } = useAuth();
  const navigate = useNavigate();

  const [overrideLanguage, setOverrideLanguage] = useState<string>(
    settings?.preferred_language || ""
  );
  const [overrideGender, setOverrideGender] = useState<string>(
    settings?.preferred_voice_gender || ""
  );
  const [practiceMode, setPracticeMode] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [result, setResult] = useState<RecognitionResponse | null>(null);
  const [bubbles, setBubbles] = useState<BubbleMessage[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cooldownActive, setCooldownActive] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [expectedGestureId, setExpectedGestureId] = useState<number | "">("");
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [partnerReply, setPartnerReply] = useState("");

  const frameBufferRef = useRef<LandmarkFrame[]>([]);
  const lastSpokenGestureIdRef = useRef<number | null>(null);
  const lastSpokenAtRef = useRef<number>(0);
  const recognizingRef = useRef(false);

  const trainedGestures = gestures.filter((g) => g.is_trained);

  const handleFrame = useCallback((frame: LandmarkFrame) => {
    frameBufferRef.current.push(frame);
    if (frameBufferRef.current.length > 36) {
      frameBufferRef.current.shift();
    }
  }, []);

  const camera = useMediaPipeCamera({
    enablePose: settings?.enable_pose_tracking ?? true,
    mirror: settings?.mirror_camera ?? true,
    onFrame: handleFrame,
  });

  const triggerSpeech = useCallback(
    async (text: string, langCode: string, rate = 1, volume = 1, gender = "female", voiceName?: string | null) => {
      try {
        const res = await api.post<{
          audio_base64?: string;
          mime_type?: string;
        }>("/speech/generate", {
          text,
          language: langCode,
          voice_gender: gender,
          voice_name: voiceName || undefined,
          speech_rate: rate,
          speech_volume: volume,
        });
        speakMessage({
          text,
          language: langCode,
          voiceGender: gender,
          voiceName,
          rate,
          volume,
          serverAudioBase64: res.audio_base64,
          serverMimeType: res.mime_type,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      } catch {
        speakMessage({
          text,
          language: langCode,
          voiceGender: gender,
          voiceName,
          rate,
          volume,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }
    },
    []
  );

  const runRecognitionPass = useCallback(async () => {
    if (recognizingRef.current || !camera.cameraActive) return;
    const recent = frameBufferRef.current.slice(-24);
    const handFrames = recent.filter((f) => f.hand_landmarks.length > 0);
    if (handFrames.length < 4) return;

    recognizingRef.current = true;
    try {
      let res: RecognitionResponse;
      if (settings?.offline_mode) {
        res = recognizeGestureOffline(recent, gestures);
      } else {
        try {
          res = await api.post<RecognitionResponse>("/gestures/recognize", {
            frames: recent,
            preferred_language: overrideLanguage || undefined,
            log_history: !practiceMode,
          });
        } catch {
          // Graceful offline fallback if server momentarily unreachable
          res = recognizeGestureOffline(recent, gestures);
        }
      }

      setResult(res);

      if (res.recognized && res.gesture_id && res.translated_message) {
        const now = Date.now();
        const cooldownMs = (settings?.cooldown_seconds ?? 2.5) * 1000;
        const sameHeld =
          lastSpokenGestureIdRef.current === res.gesture_id &&
          now - lastSpokenAtRef.current < cooldownMs * 2.2;
        const inCooldown = now - lastSpokenAtRef.current < cooldownMs;

        if (!inCooldown && !sameHeld) {
          lastSpokenGestureIdRef.current = res.gesture_id;
          lastSpokenAtRef.current = now;
          setCooldownActive(true);
          window.setTimeout(() => setCooldownActive(false), cooldownMs);

          setBubbles((prev) => [
            {
              id: `${now}-${res.gesture_id}`,
              gestureName: res.gesture_name || "Gesture",
              text: res.translated_message!,
              language: res.language || "en",
              confidence: res.confidence,
              time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
            ...prev.slice(0, 19),
          ]);

          if (autoSpeak && !practiceMode) {
            void triggerSpeech(
              res.translated_message,
              res.language || settings?.preferred_language || "en",
              res.speech_rate,
              res.speech_volume,
              overrideGender || res.voice_gender || "female",
              res.voice_name
            );
          }
          if (!practiceMode) {
            void refreshGestures();
          }
        }
      } else if (!res.recognized) {
        // Reset held-gesture lock when user lowers hand or changes pose
        lastSpokenGestureIdRef.current = null;
      }
    } finally {
      recognizingRef.current = false;
    }
  }, [
    autoSpeak,
    camera.cameraActive,
    gestures,
    overrideLanguage,
    practiceMode,
    refreshGestures,
    settings?.cooldown_seconds,
    settings?.offline_mode,
    settings?.preferred_language,
    triggerSpeech,
  ]);

  useEffect(() => {
    if (!camera.cameraActive) return;
    const interval = window.setInterval(() => {
      void runRecognitionPass();
    }, 850);
    return () => clearInterval(interval);
  }, [camera.cameraActive, runRecognitionPass]);

  const sendFeedback = async (isCorrect: boolean) => {
    if (!result) return;
    try {
      await api.post("/gestures/feedback", {
        predicted_gesture_id: result.gesture_id || null,
        expected_gesture_id: !isCorrect && expectedGestureId ? Number(expectedGestureId) : null,
        confidence_score: result.confidence,
        is_correct: isCorrect,
      });
      setFeedbackNotice(
        isCorrect
          ? "Confirmed! Recognition accuracy stats updated."
          : "Correction logged. You can also retrain that gesture with extra samples."
      );
      setCorrectionOpen(false);
      await refreshGestures();
    } catch {
      setFeedbackNotice("Unable to send feedback while offline.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
            Live AI Gesture Recognition
            {settings?.offline_mode && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold inline-flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5" /> Offline Mode
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Perform any of your {trainedGestures.length} trained gesture(s) in front of the camera.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Output language override"
            value={overrideLanguage}
            onChange={(e) => setOverrideLanguage(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          >
            <option value="">Use Gesture Language</option>
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                Speak in: {l.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-700 p-0.5 text-xs">
            {(["", "female", "male"] as const).map((g) => (
              <button
                key={g || "auto"}
                type="button"
                onClick={() => setOverrideGender(g)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold capitalize transition ${
                  overrideGender === g
                    ? "bg-sky-500/25 text-sky-200"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {g ? g : "Auto"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPracticeMode((p) => !p)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
              practiceMode
                ? "bg-violet-500/25 border-violet-400/50 text-violet-200"
                : "bg-slate-900 border-slate-700 text-slate-300"
            }`}
          >
            {practiceMode ? "Practice Mode: ON" : "Practice Mode: OFF"}
          </button>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
              autoSpeak
                ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            {autoSpeak ? "Auto-Speak: ON" : "Auto-Speak: OFF"}
          </button>
        </div>
      </div>

      {trainedGestures.length === 0 && (
        <GlassCard className="border-amber-500/40 bg-amber-950/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <p className="font-bold text-amber-100 text-sm">No trained gestures yet</p>
              <p className="text-xs text-amber-200/80">
                Create and train at least one custom gesture before using live recognition.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/create-gesture")}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
          >
            Create First Gesture
          </button>
        </GlassCard>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: Live Webcam + Recognition Banner */}
        <div className="xl:col-span-2 space-y-4">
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
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md border flex items-center gap-1.5 ${
                  cooldownActive
                    ? "bg-violet-500/25 border-violet-400/50 text-violet-100"
                    : "bg-sky-500/20 border-sky-400/40 text-sky-100"
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                {cooldownActive ? "Cooldown Active" : "AI Listening"}
              </span>
            }
          />

          {/* Recognition Output Card */}
          <GlassCard
            className={
              result?.recognized
                ? result.is_emergency
                  ? "border-rose-500/60 bg-rose-950/30"
                  : "border-sky-400/50 bg-sky-950/20"
                : ""
            }
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-widest text-sky-400 flex items-center gap-1.5">
                  {result?.recognized ? (
                    result.is_emergency ? (
                      <>
                        <ShieldAlert className="w-4 h-4 text-rose-400" /> EMERGENCY GESTURE DETECTED
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" /> GESTURE DETECTED
                      </>
                    )
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-slate-400" />{" "}
                      {result?.status === "unknown" ? "Unknown Gesture" : "Waiting for Gesture"}
                    </>
                  )}
                </span>

                {result?.recognized ? (
                  <>
                    <h2 className="text-2xl font-extrabold text-white">
                      {result.gesture_name}
                    </h2>
                    <p className="text-lg font-semibold text-sky-100">
                      Meaning: {result.translated_message}
                    </p>
                    <p className="text-xs text-slate-400">
                      Original: “{result.original_message}” • Language:{" "}
                      <strong className="text-slate-200">
                        {getLanguageMeta(result.language).name}
                      </strong>
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-300">
                    {result?.reason ||
                      "Start the camera and perform one of your trained gestures cleanly in frame."}
                  </p>
                )}
              </div>

              {/* Confidence Gauge */}
              <div className="min-w-[140px] text-right">
                <p className="text-xs text-slate-400">Confidence</p>
                <p
                  className={`text-3xl font-extrabold ${
                    result?.recognized ? "text-emerald-300" : "text-slate-300"
                  }`}
                >
                  {Math.round((result?.confidence ?? 0) * 100)}%
                </p>
                <div className="mt-1.5 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      result?.recognized
                        ? "bg-gradient-to-r from-sky-400 to-emerald-400"
                        : "bg-slate-600"
                    }`}
                    style={{ width: `${Math.round((result?.confidence ?? 0) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Speech & Feedback Controls */}
            <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!result?.translated_message}
                  onClick={() =>
                    result?.translated_message &&
                    void triggerSpeech(
                      result.translated_message,
                      result.language || "en",
                      result.speech_rate,
                      result.speech_volume,
                      result.voice_gender || "female",
                      result.voice_name
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Volume2 className="w-4 h-4" /> Speak Now
                </button>
                <button
                  type="button"
                  disabled={!result?.translated_message}
                  onClick={() =>
                    result?.translated_message &&
                    void triggerSpeech(
                      result.translated_message,
                      result.language || "en",
                      result.speech_rate,
                      result.speech_volume,
                      result.voice_gender || "female",
                      result.voice_name
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Repeat className="w-4 h-4" /> Repeat Voice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsSpeaking(false);
                  }}
                  className={`px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                    isSpeaking
                      ? "bg-rose-500/25 border-rose-400/50 text-rose-200"
                      : "bg-slate-900 border-slate-700 text-slate-300"
                  }`}
                >
                  <VolumeX className="w-4 h-4" /> Stop Voice
                </button>
              </div>

              {result && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void sendFeedback(true)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs inline-flex items-center gap-1"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Accurate
                  </button>
                  <button
                    type="button"
                    onClick={() => setCorrectionOpen((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs inline-flex items-center gap-1"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" /> Correct Prediction
                  </button>
                </div>
              )}
            </div>

            {correctionOpen && (
              <div className="mt-3 p-3 rounded-xl bg-slate-900/90 border border-slate-700 flex flex-wrap items-center gap-2">
                <select
                  value={expectedGestureId}
                  onChange={(e) => setExpectedGestureId(e.target.value ? Number(e.target.value) : "")}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="">Which gesture did you perform?</option>
                  {trainedGestures.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void sendFeedback(false)}
                  className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  Submit Correction
                </button>
                {expectedGestureId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/create-gesture?retrain=${expectedGestureId}`)}
                    className="px-3 py-2 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-semibold"
                  >
                    Retrain Selected Gesture
                  </button>
                )}
              </div>
            )}

            {feedbackNotice && (
              <p className="mt-2 text-xs text-emerald-300">{feedbackNotice}</p>
            )}
          </GlassCard>
        </div>

        {/* Right: Conversation Mode Bubbles & Candidate Scores */}
        <div className="space-y-4">
          <GlassCard>
            <h2 className="text-sm font-bold text-white mb-3">Top Match Candidates</h2>
            {result?.candidates?.length ? (
              <div className="space-y-2.5">
                {result.candidates.map((cand) => (
                  <div
                    key={cand.gesture_id}
                    className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{cand.gesture_name}</span>
                      <span className="text-sky-300 font-bold">
                        {Math.round(cand.confidence * 100)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex justify-between">
                      <span>Pose {Math.round(cand.static_similarity * 100)}%</span>
                      <span>Motion {Math.round(cand.temporal_similarity * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Candidate similarity scores appear here as your hand moves.
              </p>
            )}
          </GlassCard>

          <GlassCard className="flex flex-col h-[440px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-sky-400" /> Two-Way Conversation
              </h2>
              <div className="flex items-center gap-2">
                <AudioWaveform active={isSpeaking} />
                {bubbles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBubbles([])}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {bubbles.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-12">
                  Recognized gestures and partner replies appear here as live conversation bubbles.
                </p>
              ) : (
                bubbles.map((b) => (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-2xl border ${
                      b.gestureName === "Partner Reply"
                        ? "rounded-br-sm bg-violet-500/15 border-violet-400/30"
                        : "rounded-bl-sm bg-gradient-to-br from-sky-500/20 to-violet-500/15 border-sky-400/30"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-sky-300 mb-1">
                      <span className="font-semibold">{b.gestureName}</span>
                      <span>
                        {b.gestureName === "Partner Reply"
                          ? b.time
                          : `${Math.round(b.confidence * 100)}% • ${b.time}`}
                      </span>
                    </div>
                    <p className="text-base font-semibold text-white">{b.text}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {getLanguageMeta(b.language).name}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const msg = partnerReply.trim();
                if (!msg) return;
                const targetLang = overrideLanguage || settings?.preferred_language || "en";
                let spokenText = msg;
                try {
                  const tr = await api.post<{ translated_text: string }>("/translate", {
                    text: msg,
                    source_language: "auto",
                    target_language: targetLang,
                  });
                  if (tr.translated_text) spokenText = tr.translated_text;
                } catch {
                  // fallback to original text
                }
                setBubbles((prev) => [
                  {
                    id: `partner-${Date.now()}`,
                    gestureName: "Partner Reply",
                    text: spokenText,
                    language: targetLang,
                    confidence: 1,
                    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                  },
                  ...prev.slice(0, 19),
                ]);
                setPartnerReply("");
                void triggerSpeech(
                  spokenText,
                  targetLang,
                  settings?.speech_rate ?? 1.0,
                  settings?.speech_volume ?? 1.0,
                  settings?.preferred_voice_gender || "female"
                );
              }}
              className="mt-3 pt-3 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={partnerReply}
                onChange={(e) => setPartnerReply(e.target.value)}
                placeholder="Partner reply (translates & speaks)..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                disabled={!partnerReply.trim()}
                aria-label="Send partner reply"
                className="p-2 rounded-xl bg-violet-500/25 border border-violet-400/40 text-violet-200 disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};
