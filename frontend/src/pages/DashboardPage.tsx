import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Bot,
  Camera,
  FolderHeart,
  Globe,
  History,
  MessageSquareText,
  PlusCircle,
  Settings,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Volume2,
} from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { CommunicationLog, Gesture } from "../types";
import { getLanguageMeta } from "../utils/languages";
import { speakMessage } from "../utils/speech";

export const DashboardPage: React.FC = () => {
  const { user, settings, gestures, updateSettings } = useAuth();
  const navigate = useNavigate();
  const [history, setHistory] = useState<CommunicationLog[]>([]);

  useEffect(() => {
    api
      .get<CommunicationLog[]>("/communication/history?limit=6")
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);

  const trainedGestures = gestures.filter((g) => g.is_trained);
  const mostUsed = [...gestures].sort((a, b) => b.usage_count - a.usage_count).slice(0, 3);
  const langMeta = getLanguageMeta(settings?.preferred_language || user?.profile?.preferred_language);

  const speakSavedGesture = async (g: Gesture) => {
    const text = g.translated_message || g.original_message;
    try {
      const speech = await api.post<{ audio_base64?: string; mime_type?: string }>(
        "/speech/generate",
        {
          text,
          language: g.preferred_language,
          voice_gender: g.voice_gender,
          speech_rate: g.speech_rate,
          speech_volume: g.speech_volume,
        }
      );
      speakMessage({
        text,
        language: g.preferred_language,
        voiceGender: g.voice_gender,
        rate: g.speech_rate,
        volume: g.speech_volume,
        serverAudioBase64: speech.audio_base64,
        serverMimeType: speech.mime_type,
      });
    } catch {
      speakMessage({
        text,
        language: g.preferred_language,
        voiceGender: g.voice_gender,
        rate: g.speech_rate,
        volume: g.speech_volume,
      });
    }
  };

  const quickActions = [
    {
      title: "Start Live Communication",
      desc: "Recognize your gestures and speak in real time",
      icon: Camera,
      to: "/live",
      gradient: "from-sky-500/25 via-blue-600/20 to-indigo-600/20 border-sky-400/35",
    },
    {
      title: "Create New Gesture",
      desc: "7-step personal gesture recorder & AI trainer",
      icon: PlusCircle,
      to: "/create-gesture",
      gradient: "from-violet-500/25 via-purple-600/20 to-fuchsia-600/20 border-violet-400/35",
    },
    {
      title: "My Gesture Library",
      desc: "View, test, edit, retrain, or duplicate gestures",
      icon: FolderHeart,
      to: "/library",
      gradient: "from-indigo-500/20 to-sky-500/15 border-indigo-400/25",
    },
    {
      title: "Text-to-Voice & Quick Phrases",
      desc: "Type or tap preset phrases for instant speech",
      icon: MessageSquareText,
      to: "/text-to-voice",
      gradient: "from-emerald-500/20 to-teal-500/15 border-emerald-400/25",
    },
    {
      title: "AI Assistant",
      desc: "Get gesture ideas & accuracy tips",
      icon: Bot,
      to: "/assistant",
      gradient: "from-cyan-500/20 to-blue-500/15 border-cyan-400/25",
    },
    {
      title: "Emergency Communication",
      desc: "SOS gestures, trusted contacts & one-tap call",
      icon: ShieldAlert,
      to: "/emergency",
      gradient: "from-rose-500/20 to-orange-500/15 border-rose-400/35",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Welcome */}
      <div className="rounded-3xl p-6 bg-gradient-to-r from-sky-950/60 via-indigo-950/50 to-violet-950/55 border border-sky-400/25 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400">
            <Sparkles className="w-3.5 h-3.5" /> Personal Voice Command Center
          </span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Welcome, {user?.profile?.display_name || user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Your custom gestures, neural Male & Female voices, and 17-language engine are ready.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {settings && (
            <div className="inline-flex rounded-xl bg-slate-950/80 border border-slate-700/80 p-1">
              {(["female", "male"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => void updateSettings({ preferred_voice_gender: g })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                    settings.preferred_voice_gender === g
                      ? "bg-gradient-to-r from-sky-500/30 to-violet-500/30 text-white border border-sky-400/40"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {g} Voice
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate("/settings")}
            className="px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-sm text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-2 transition"
          >
            <Settings className="w-4 h-4 text-sky-400" /> Settings
          </button>
          <button
            type="button"
            onClick={() => navigate("/live")}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg shadow-sky-900/40 hover:brightness-110 transition"
          >
            <Camera className="w-4 h-4" /> Start Live Camera
          </button>
        </div>
      </div>

      {/* Dashboard 5 Key Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <GlassCard>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Gestures Created
            </span>
            <FolderHeart className="w-5 h-5 text-sky-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-white">{gestures.length}</p>
          <p className="mt-1 text-xs text-slate-400">
            {trainedGestures.length} trained and active for recognition
          </p>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Preferred Language
            </span>
            <Globe className="w-5 h-5 text-violet-400" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-white">{langMeta.name}</p>
          <p className="mt-1 text-xs text-slate-400">
            Native script: {langMeta.native_name} • Voice: {settings?.preferred_voice_gender || "female"}
          </p>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              AI Recognition Status
            </span>
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <p className="mt-3 text-xl font-bold text-emerald-300">
            {trainedGestures.length > 0 ? "Active & Calibrated" : "Needs First Gesture"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Threshold {Math.round((settings?.confidence_threshold ?? 0.72) * 100)}% •{" "}
            {settings?.offline_mode ? "Offline Mode" : "Online + Cached"}
          </p>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Most-Used Gesture
            </span>
            <TrendingUp className="w-5 h-5 text-amber-400" />
          </div>
          <p className="mt-3 text-xl font-bold text-white truncate">
            {mostUsed[0]?.name || "None yet"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {mostUsed[0] ? `Spoken ${mostUsed[0].usage_count} times` : "Create a gesture to start"}
          </p>
        </GlassCard>
      </div>

      {/* 1-Tap Gesture Soundboard */}
      {gestures.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-sky-400" /> One-Tap Gesture Voice Soundboard
            </h2>
            <span className="text-xs text-slate-400">Tap any saved gesture to speak immediately</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {gestures.slice(0, 4).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => void speakSavedGesture(g)}
                className="p-4 rounded-2xl glass-panel glass-panel-hover text-left flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{g.name}</p>
                  <p className="text-xs text-sky-300 truncate mt-0.5">
                    {g.translated_message || g.original_message}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center shrink-0">
                  <Volume2 className="w-4 h-4 text-sky-300" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Guided Starter Gesture Templates */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-violet-400" /> Guided Gesture Templates
          </h2>
          <span className="text-xs text-slate-400">Click any template to record your own hand sign</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { name: "Water Request", msg: "I need water.", cat: "food" },
            { name: "Need Help", msg: "I need help.", cat: "health" },
            { name: "Hungry", msg: "I am hungry.", cat: "food" },
            { name: "Call Family", msg: "Please call my family.", cat: "family" },
          ].map((tpl) => (
            <button
              key={tpl.name}
              type="button"
              onClick={() =>
                navigate(
                  `/create-gesture?templateName=${encodeURIComponent(tpl.name)}&templateMsg=${encodeURIComponent(
                    tpl.msg
                  )}&templateCat=${encodeURIComponent(tpl.cat)}`
                )
              }
              className="p-4 rounded-2xl glass-panel glass-panel-hover text-left flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">{tpl.name}</p>
                <p className="text-xs text-violet-300 truncate mt-0.5">“{tpl.msg}”</p>
              </div>
              <PlusCircle className="w-5 h-5 text-violet-400 shrink-0" />
            </button>
          ))}
        </div>
      </div>

      {/* Main Feature Launchers */}
      <div>
        <h2 className="text-lg font-bold text-white mb-3">Quick Launch</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.to}
                type="button"
                onClick={() => navigate(act.to)}
                className={`text-left rounded-2xl p-5 bg-gradient-to-br border backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-xl ${act.gradient}`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-slate-950/50 border border-white/10 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">{act.title}</h3>
                    <p className="text-xs text-slate-300/85 mt-0.5">{act.desc}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Most-Used & Recent Communication History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-sky-400" /> Top Gestures & Recognition Analytics
            </h2>
            <button
              type="button"
              onClick={() => navigate("/library")}
              className="text-xs text-sky-400 hover:text-sky-300 font-semibold"
            >
              View All
            </button>
          </div>
          {mostUsed.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No gestures created yet. Click <strong>Create New Gesture</strong> to record your first sign.
            </p>
          ) : (
            <div className="space-y-3">
              {mostUsed.map((g) => (
                <div
                  key={g.id}
                  className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white text-sm truncate">{g.name}</p>
                    <p className="text-xs text-slate-400 truncate">{g.original_message}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-semibold text-sky-300">
                      {g.usage_count} uses
                    </span>
                    <p className="text-[11px] text-slate-500">
                      {g.accuracy_score !== null && g.accuracy_score !== undefined
                        ? `${g.accuracy_score}% accuracy`
                        : `${g.sample_count} samples`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-violet-400" /> Recent Communication
            </h2>
            <button
              type="button"
              onClick={() => navigate("/live")}
              className="text-xs text-violet-400 hover:text-violet-300 font-semibold"
            >
              Open Live Mode
            </button>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              Your spoken gesture and text messages will appear here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 font-medium capitalize">
                        {item.mode}
                      </span>
                      {item.recognized_gesture_name && (
                        <span className="text-xs font-semibold text-slate-200 truncate">
                          {item.recognized_gesture_name}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-white">{item.translated_message}</p>
                  </div>
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {getLanguageMeta(item.language).name}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
};
