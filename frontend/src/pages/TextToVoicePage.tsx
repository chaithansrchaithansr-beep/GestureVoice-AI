import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Eraser,
  History,
  Languages,
  Maximize2,
  Mic,
  MicOff,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AudioWaveform } from "../components/AudioWaveform";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { CommunicationLog, TranslationResult } from "../types";
import { getLanguageMeta, SUPPORTED_LANGUAGES } from "../utils/languages";
import { downloadAudioBase64, speakMessage, stopSpeaking } from "../utils/speech";

const CUSTOM_PHRASES_KEY = "gesturevoice_custom_phrases_v1";

const CATEGORIZED_PHRASES = [
  { group: "Essential", items: ["I need help.", "I need water.", "I am hungry.", "I am thirsty."] },
  { group: "Medical & Care", items: ["I need a doctor.", "I am feeling uncomfortable.", "I need medicine.", "Please call my family."] },
  { group: "Conversation", items: ["Hello, how are you?", "Please wait a moment.", "Thank you.", "Yes.", "No."] },
];

export const TextToVoicePage: React.FC = () => {
  const { settings } = useAuth();
  const [text, setText] = useState("");
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState(settings?.preferred_language || "kn");
  const [speechRate, setSpeechRate] = useState(settings?.speech_rate ?? 1.0);
  const [speechVolume, setSpeechVolume] = useState(settings?.speech_volume ?? 1.0);
  const [voiceGender, setVoiceGender] = useState(settings?.preferred_voice_gender || "female");
  const [selectedNeuralVoice, setSelectedNeuralVoice] = useState("");
  const [neuralVoices, setNeuralVoices] = useState<{
    male: { id: string; label: string }[];
    female: { id: string; label: string }[];
  }>({ male: [], female: [] });
  const [autoTranslate, setAutoTranslate] = useState(true);

  const [translated, setTranslated] = useState<TranslationResult | null>(null);
  const [backTranslation, setBackTranslation] = useState<string | null>(null);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [lastSpoken, setLastSpoken] = useState<{
    text: string;
    language: string;
    audioBase64?: string | null;
    mimeType?: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const [customPhrases, setCustomPhrases] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PHRASES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [recentHistory, setRecentHistory] = useState<CommunicationLog[]>([]);

  const loadHistory = () => {
    api
      .get<CommunicationLog[]>("/communication/history?limit=8")
      .then(setRecentHistory)
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    setMicSupported(Boolean(SpeechRec));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    api
      .get<Record<string, { male: { id: string; label: string }[]; female: { id: string; label: string }[] }>>(
        `/speech/voices?language=${encodeURIComponent(targetLang)}`
      )
      .then((res) => {
        const entry = res[targetLang] || { male: [], female: [] };
        setNeuralVoices(entry);
        const list = voiceGender === "male" ? entry.male : entry.female;
        setSelectedNeuralVoice(list[0]?.id || "");
      })
      .catch(() => setNeuralVoices({ male: [], female: [] }));
  }, [targetLang, voiceGender]);

  useEffect(() => {
    if (!autoTranslate || !text.trim() || sourceLang === targetLang) return;
    const handle = window.setTimeout(() => {
      void handleTranslate(text, sourceLang, targetLang);
    }, 650);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, sourceLang, targetLang, autoTranslate]);

  const handleTranslate = async (
    sourceText = text,
    src = sourceLang,
    dst = targetLang,
    forceRefresh = false
  ) => {
    if (!sourceText.trim()) return null;
    setTranslating(true);
    setAudioStatus(null);
    setBackTranslation(null);
    try {
      const res = await api.post<TranslationResult>("/translate", {
        text: sourceText.trim(),
        source_language: src,
        target_language: dst,
        force_refresh: forceRefresh,
      });
      setTranslated(res);
      return res;
    } catch {
      setAudioStatus("Translation server unavailable right now.");
      return null;
    } finally {
      setTranslating(false);
    }
  };

  const handleBackTranslateCheck = async () => {
    if (!translated?.translated_text || targetLang === "en") return;
    try {
      const check = await api.post<TranslationResult>("/translate", {
        text: translated.translated_text,
        source_language: targetLang,
        target_language: "en",
      });
      setBackTranslation(check.translated_text);
    } catch {
      setBackTranslation("Verification unavailable while offline.");
    }
  };

  const playVoice = async (
    messageText: string,
    langCode: string,
    originalText: string,
    mode: "text" | "quick" = "text"
  ) => {
    setAudioStatus("Preparing voice audio...");
    try {
      const speech = await api.post<{
        mode: string;
        provider: string;
        voice_used?: string | null;
        audio_base64?: string | null;
        mime_type?: string | null;
        warning?: string | null;
      }>("/speech/generate", {
        text: messageText,
        language: langCode,
        voice_gender: voiceGender,
        voice_name: selectedNeuralVoice || undefined,
        speech_rate: speechRate,
        speech_volume: speechVolume,
      });

      setLastSpoken({
        text: messageText,
        language: langCode,
        audioBase64: speech.audio_base64,
        mimeType: speech.mime_type,
      });

      setAudioStatus(
        speech.warning
          ? speech.warning
          : speech.mode === "server_audio"
          ? `Playing ${voiceGender.toUpperCase()} voice (${speech.voice_used || speech.provider})`
          : `Playing device ${voiceGender} voice (${getLanguageMeta(langCode).name})`
      );

      speakMessage({
        text: messageText,
        language: langCode,
        voiceGender,
        rate: speechRate,
        volume: speechVolume,
        serverAudioBase64: speech.audio_base64,
        serverMimeType: speech.mime_type,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (msg) => setAudioStatus(msg),
      });
    } catch {
      setLastSpoken({ text: messageText, language: langCode });
      setAudioStatus("Using device speech synthesis fallback.");
      speakMessage({
        text: messageText,
        language: langCode,
        voiceGender,
        rate: speechRate,
        volume: speechVolume,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (msg) => setAudioStatus(msg),
      });
    }

    void api
      .post("/communication/history", {
        mode,
        original_message: originalText,
        translated_message: messageText,
        language: langCode,
        was_spoken: true,
      })
      .then(loadHistory)
      .catch(() => {});
  };

  const handleSpeak = async (customText?: string, mode: "text" | "quick" = "text") => {
    const raw = (customText ?? text).trim();
    if (!raw) return;

    let finalMessage = raw;
    if (sourceLang !== targetLang) {
      const res = await handleTranslate(raw, customText ? "auto" : sourceLang, targetLang);
      if (res?.translated_text) {
        finalMessage = res.translated_text;
      }
    }
    await playVoice(finalMessage, targetLang, raw, mode);
  };

  const handleSwapLanguages = () => {
    if (sourceLang === "auto") {
      setSourceLang(targetLang);
      setTargetLang("en");
    } else {
      const prevSrc = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSrc);
    }
    if (translated?.translated_text) {
      setText(translated.translated_text);
      setTranslated(null);
    }
  };

  const toggleMicDictation = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = sourceLang === "auto" ? "en-US" : getLanguageMeta(sourceLang).bcp47;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setText(spoken);
        void handleSpeak(spoken, "text");
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const saveCustomPhrase = () => {
    const clean = text.trim();
    if (!clean || customPhrases.includes(clean)) return;
    const updated = [clean, ...customPhrases].slice(0, 12);
    setCustomPhrases(updated);
    localStorage.setItem(CUSTOM_PHRASES_KEY, JSON.stringify(updated));
  };

  const removeCustomPhrase = (phrase: string) => {
    const updated = customPhrases.filter((p) => p !== phrase);
    setCustomPhrases(updated);
    localStorage.setItem(CUSTOM_PHRASES_KEY, JSON.stringify(updated));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400">
            <Sparkles className="w-3.5 h-3.5" /> Multilingual Voice Studio
          </span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-white">
            Voice Translator & Text-to-Speech
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Translate across 17 languages with native neural MP3 audio, live microphone dictation, and
            one-tap quick phrases.
          </p>
        </div>
        <AudioWaveform
          active={isSpeaking}
          label={isSpeaking ? "Speaking Aloud..." : "Audio Engine Ready"}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Translator & Speech Controls */}
        <div className="xl:col-span-2 space-y-5">
          <GlassCard className="space-y-5">
            {/* Language Switcher Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  From Language
                </label>
                <select
                  aria-label="Source language"
                  value={sourceLang}
                  onChange={(e) => {
                    setSourceLang(e.target.value);
                    setTranslated(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  <option value="auto">Auto-Detect Language</option>
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.native_name})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleSwapLanguages}
                title="Swap languages"
                aria-label="Swap source and target languages"
                className="mx-auto mt-4 sm:mt-4 p-2.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 hover:bg-sky-500/25 transition"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Speak Output In
                </label>
                <select
                  aria-label="Select speech language"
                  value={targetLang}
                  onChange={(e) => {
                    setTargetLang(e.target.value);
                    setTranslated(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.native_name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Text Input + Voice Dictation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="ttv-input" className="text-sm font-bold text-slate-200">
                  Message Input
                </label>
                <div className="flex items-center gap-2">
                  {micSupported && (
                    <button
                      type="button"
                      onClick={toggleMicDictation}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                        isListening
                          ? "bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse"
                          : "bg-slate-900 border-slate-700 text-sky-300 hover:border-sky-400/50"
                      }`}
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" /> Listening...
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" /> Voice Input
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!text.trim()}
                    onClick={saveCustomPhrase}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-violet-300 inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> Pin Phrase
                  </button>
                </div>
              </div>

              <textarea
                id="ttv-input"
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type or dictate any message — e.g. I need water, or ask a question..."
                className="w-full p-4 rounded-2xl bg-slate-950/90 border border-slate-700/80 text-white text-lg placeholder-slate-500"
              />
            </div>

            {/* Inline Voice Studio Tuning */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Voice Gender
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                  {(["female", "male"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setVoiceGender(g)}
                      className={`py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                        voiceGender === g
                          ? "bg-gradient-to-r from-sky-500/30 to-violet-500/30 text-white border border-sky-400/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Neural Voice Profile
                </label>
                <select
                  aria-label="Neural voice profile"
                  value={selectedNeuralVoice}
                  onChange={(e) => setSelectedNeuralVoice(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {(voiceGender === "male" ? neuralVoices.male : neuralVoices.female).length > 0 ? (
                    (voiceGender === "male" ? neuralVoices.male : neuralVoices.female).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))
                  ) : (
                    <option value="">Auto ({voiceGender} voice)</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Speed: {speechRate.toFixed(2)}x
                </label>
                <input
                  type="range"
                  min="0.6"
                  max="1.5"
                  step="0.05"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-slate-400">
                    Volume: {Math.round(speechVolume * 100)}%
                  </label>
                  <label className="inline-flex items-center gap-1 text-[10px] text-sky-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoTranslate}
                      onChange={(e) => setAutoTranslate(e.target.checked)}
                      className="accent-sky-400"
                    />
                    Live
                  </label>
                </div>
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
            </div>

            {/* Translation Result Card */}
            {translated && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-500/15 to-violet-500/10 border border-sky-400/35 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-300">
                    {getLanguageMeta(translated.target_language).name} (
                    {getLanguageMeta(translated.target_language).native_name}) •{" "}
                    <span className="text-slate-400 font-normal">{translated.provider}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {targetLang !== "en" && (
                      <button
                        type="button"
                        onClick={() => void handleBackTranslateCheck()}
                        className="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-emerald-300 inline-flex items-center gap-1"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Verify Meaning
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleTranslate(text, sourceLang, targetLang, true)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-sky-300 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-translate
                    </button>
                    <button
                      type="button"
                      onClick={() => setFullScreenOpen(true)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-violet-300 inline-flex items-center gap-1"
                    >
                      <Maximize2 className="w-3.5 h-3.5" /> Big Display
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(translated.translated_text);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <p className="text-2xl font-extrabold text-white leading-snug">
                  {translated.translated_text}
                </p>
                {backTranslation && (
                  <p className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-1.5">
                    Meaning check (EN): <strong>{backTranslation}</strong>
                  </p>
                )}
                {translated.warning && (
                  <p className="text-xs text-amber-300">{translated.warning}</p>
                )}
              </div>
            )}

            {audioStatus && (
              <p className="text-xs text-sky-300 font-medium">{audioStatus}</p>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!text.trim() || translating}
                onClick={() => void handleTranslate()}
                className="px-5 py-3 rounded-xl bg-slate-900 border border-slate-700 hover:border-sky-400/50 text-sm font-semibold text-slate-200 inline-flex items-center gap-2 disabled:opacity-40"
              >
                <Languages className="w-4 h-4 text-sky-400" />
                {translating ? "Translating..." : "Translate"}
              </button>

              <button
                type="button"
                disabled={!text.trim()}
                onClick={() => void handleSpeak(text, "text")}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-sky-900/40 hover:brightness-110 disabled:opacity-40"
              >
                <Volume2 className="w-4 h-4" /> Translate & Speak
              </button>

              <button
                type="button"
                disabled={!lastSpoken}
                onClick={() =>
                  lastSpoken &&
                  speakMessage({
                    text: lastSpoken.text,
                    language: lastSpoken.language,
                    voiceGender,
                    rate: speechRate,
                    volume: speechVolume,
                    serverAudioBase64: lastSpoken.audioBase64,
                    serverMimeType: lastSpoken.mimeType,
                    onStart: () => setIsSpeaking(true),
                    onEnd: () => setIsSpeaking(false),
                  })
                }
                className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold text-slate-200 inline-flex items-center gap-2 disabled:opacity-40"
              >
                <Repeat className="w-4 h-4" /> Repeat Audio
              </button>

              {lastSpoken?.audioBase64 && lastSpoken?.mimeType && (
                <button
                  type="button"
                  onClick={() =>
                    downloadAudioBase64(
                      lastSpoken.audioBase64!,
                      lastSpoken.mimeType!,
                      `gesturevoice-${lastSpoken.language}.mp3`
                    )
                  }
                  className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" /> Save MP3
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setIsSpeaking(false);
                }}
                className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold text-slate-300 inline-flex items-center gap-2"
              >
                <VolumeX className="w-4 h-4" /> Stop
              </button>

              <button
                type="button"
                onClick={() => {
                  setText("");
                  setTranslated(null);
                  setAudioStatus(null);
                }}
                className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold text-slate-400 inline-flex items-center gap-2 ml-auto"
              >
                <Eraser className="w-4 h-4" /> Clear Message
              </button>
            </div>
          </GlassCard>

          {/* Categorized & Pinned Quick Phrases */}
          <div className="space-y-4">
            {customPhrases.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-violet-300">
                  My Pinned Phrases
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {customPhrases.map((phrase) => (
                    <div
                      key={phrase}
                      className="p-3 rounded-xl glass-panel flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setText(phrase);
                          void handleSpeak(phrase, "quick");
                        }}
                        className="text-left text-sm font-semibold text-white hover:text-sky-300 flex-1 truncate"
                      >
                        {phrase}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCustomPhrase(phrase)}
                        className="text-slate-500 hover:text-rose-400"
                        aria-label={`Remove ${phrase}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <h2 className="text-lg font-bold text-white">
              Frequently Used Phrases (Tap to Translate & Speak)
            </h2>

            <div className="space-y-4">
              {CATEGORIZED_PHRASES.map((cat) => (
                <div key={cat.group} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {cat.group}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {cat.items.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => {
                          setText(phrase);
                          void handleSpeak(phrase, "quick");
                        }}
                        className="p-3.5 rounded-2xl glass-panel glass-panel-hover text-left flex flex-col justify-between gap-2"
                      >
                        <span className="text-sm font-bold text-white">{phrase}</span>
                        <span className="text-[11px] text-sky-400 font-semibold inline-flex items-center gap-1">
                          <Volume2 className="w-3.5 h-3.5" /> Speak in {getLanguageMeta(targetLang).name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Quick Replay History */}
        <GlassCard className="h-fit space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-violet-400" /> Quick Replay History
            </h2>
            <span className="text-[11px] text-slate-400">{recentHistory.length} recent</span>
          </div>
          {recentHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Spoken translations appear here for instant one-tap replay.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {recentHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    void playVoice(item.translated_message, item.language, item.original_message, "quick")
                  }
                  className="w-full text-left p-3 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-sky-400/50 transition space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-sky-300 font-semibold">
                      {getLanguageMeta(item.language).name}
                    </span>
                    <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-white">{item.translated_message}</p>
                  {item.original_message !== item.translated_message && (
                    <p className="text-[11px] text-slate-400 truncate">{item.original_message}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Full-Screen Listener Card Modal */}
      {fullScreenOpen && translated && (
        <div className="fixed inset-0 z-50 bg-[#020617]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
          <button
            type="button"
            onClick={() => setFullScreenOpen(false)}
            className="absolute top-6 right-6 p-3 rounded-2xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
            aria-label="Close big display"
          >
            <X className="w-6 h-6" />
          </button>
          <p className="text-sm uppercase tracking-widest text-sky-400 font-bold">
            {getLanguageMeta(translated.target_language).name}
          </p>
          <p className="mt-4 text-4xl sm:text-6xl font-extrabold text-white max-w-4xl leading-tight">
            {translated.translated_text}
          </p>
          <p className="mt-6 text-lg text-slate-400">{translated.source_text}</p>
          <button
            type="button"
            onClick={() =>
              void playVoice(translated.translated_text, targetLang, text, "text")
            }
            className="mt-8 px-8 py-4 rounded-2xl bg-gradient-to-r from-sky-500 to-violet-600 text-white font-bold text-lg inline-flex items-center gap-3 shadow-2xl"
          >
            <Volume2 className="w-6 h-6" /> Speak Aloud
          </button>
        </div>
      )}
    </div>
  );
};
