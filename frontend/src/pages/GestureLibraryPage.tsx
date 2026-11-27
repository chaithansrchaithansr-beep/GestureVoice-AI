import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Copy,
  Edit3,
  Eye,
  Flame,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { Gesture } from "../types";
import { GESTURE_CATEGORIES, getLanguageMeta, SUPPORTED_LANGUAGES } from "../utils/languages";
import { speakMessage } from "../utils/speech";

export const GestureLibraryPage: React.FC = () => {
  const { gestures, refreshGestures } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [trainedOnly, setTrainedOnly] = useState(false);

  const [viewing, setViewing] = useState<Gesture | null>(null);
  const [editing, setEditing] = useState<Gesture | null>(null);
  const [editName, setEditName] = useState("");
  const [editMessage, setEditMessage] = useState("");
  const [editCategory, setEditCategory] = useState("daily");
  const [editLang, setEditLang] = useState("en");
  const [editThreshold, setEditThreshold] = useState(0.72);
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return gestures.filter((g) => {
      if (category !== "all" && g.category !== category) return false;
      if (trainedOnly && !g.is_trained) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          g.name.toLowerCase().includes(q) ||
          g.original_message.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [gestures, category, trainedOnly, query]);

  const openEdit = (g: Gesture) => {
    setEditing(g);
    setEditName(g.name);
    setEditMessage(g.original_message);
    setEditCategory(g.category);
    setEditLang(g.preferred_language);
    setEditThreshold(g.confidence_threshold);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    try {
      await api.put(`/gestures/${editing.id}`, {
        name: editName,
        original_message: editMessage,
        category: editCategory,
        preferred_language: editLang,
        confidence_threshold: editThreshold,
      });
      setEditing(null);
      await refreshGestures();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (g: Gesture) => {
    if (!window.confirm(`Delete gesture "${g.name}" and its training samples?`)) return;
    setBusyId(g.id);
    try {
      await api.del(`/gestures/${g.id}`);
      await refreshGestures();
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (g: Gesture) => {
    setBusyId(g.id);
    try {
      await api.post(`/gestures/${g.id}/duplicate`);
      await refreshGestures();
    } finally {
      setBusyId(null);
    }
  };

  const handleSpeakGesture = async (g: Gesture) => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">My Gesture Library</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your custom gestures, review accuracy metrics, and retrain anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/create-gesture")}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg shadow-sky-900/40"
        >
          <Plus className="w-4 h-4" /> Create New Gesture
        </button>
      </div>

      {/* Search & Category Filters */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search gesture name or spoken message..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700 text-sm text-white"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={trainedOnly}
              onChange={(e) => setTrainedOnly(e.target.checked)}
              className="accent-sky-400"
            />
            Trained Only
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
              category === "all"
                ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                : "bg-slate-900/70 border-slate-800 text-slate-400"
            }`}
          >
            All Categories
          </button>
          {GESTURE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                category === c.id
                  ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                  : "bg-slate-900/70 border-slate-800 text-slate-400"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <GlassCard className="text-center py-12 space-y-3">
          <p className="text-slate-300 font-semibold">No gestures match your current filter.</p>
          <button
            type="button"
            onClick={() => navigate("/create-gesture")}
            className="px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-semibold"
          >
            Create New Gesture
          </button>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((g) => (
            <GlassCard key={g.id} hoverable className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-white truncate">{g.name}</h2>
                      {g.is_emergency && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold inline-flex items-center gap-1">
                          <Flame className="w-3 h-3" /> SOS
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 capitalize mt-0.5">
                      {g.category} • {g.gesture_type} •{" "}
                      {g.is_trained ? (
                        <span className="text-emerald-300 font-semibold">Trained</span>
                      ) : (
                        <span className="text-amber-300 font-semibold">Untrained</span>
                      )}
                    </p>
                  </div>

                  {/* SVG Skeleton Preview */}
                  {g.preview_svg ? (
                    <div
                      className="w-20 h-16 rounded-xl overflow-hidden border border-slate-700/70 shrink-0"
                      dangerouslySetInnerHTML={{ __html: g.preview_svg }}
                    />
                  ) : (
                    <div className="w-20 h-16 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] text-slate-500 shrink-0">
                      No Preview
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                  <p className="text-xs text-slate-400">Assigned Meaning</p>
                  <p className="text-sm font-semibold text-white">
                    {g.translated_message || g.original_message}
                  </p>
                  {g.translated_message && g.translated_message !== g.original_message && (
                    <p className="text-[11px] text-slate-400">EN: {g.original_message}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <p className="text-slate-400 text-[10px]">Language</p>
                    <p className="font-semibold text-sky-300 truncate">
                      {getLanguageMeta(g.preferred_language).name}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <p className="text-slate-400 text-[10px]">Samples</p>
                    <p className="font-semibold text-white">{g.sample_count}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <p className="text-slate-400 text-[10px]">Performance</p>
                    <p className="font-semibold text-emerald-300">
                      {g.accuracy_score !== null && g.accuracy_score !== undefined
                        ? `${g.accuracy_score}%`
                        : `${g.usage_count} uses`}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Voice: {g.voice_gender} ({g.speech_rate}x) • Last used:{" "}
                  {g.last_used_at ? new Date(g.last_used_at).toLocaleDateString() : "Never"}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewing(g)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1 hover:border-sky-400/50"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </button>
                <button
                  type="button"
                  onClick={() => void handleSpeakGesture(g)}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-xs text-sky-200 inline-flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Speak
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/live")}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200"
                >
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(g)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/create-gesture?retrain=${g.id}`)}
                  className="px-2.5 py-1.5 rounded-lg bg-violet-500/15 border border-violet-400/30 text-xs text-violet-200 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retrain
                </button>
                <button
                  type="button"
                  disabled={busyId === g.id}
                  onClick={() => void handleDuplicate(g)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  disabled={busyId === g.id}
                  onClick={() => void handleDelete(g)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {/* View Details Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="max-w-lg w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-white">{viewing.name}</h3>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-slate-300">
              <p><strong>Original Message:</strong> {viewing.original_message}</p>
              <p><strong>Translated ({getLanguageMeta(viewing.preferred_language).name}):</strong> {viewing.translated_message}</p>
              <p><strong>Samples Collected:</strong> {viewing.sample_count}</p>
              <p><strong>Confidence Threshold:</strong> {Math.round(viewing.confidence_threshold * 100)}%</p>
              <p><strong>Usage Count:</strong> {viewing.usage_count}</p>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="max-w-lg w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-white">Edit Gesture</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Message</label>
                <input
                  type="text"
                  required
                  value={editMessage}
                  onChange={(e) => setEditMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {GESTURE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Language</label>
                  <select
                    value={editLang}
                    onChange={(e) => setEditLang(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>{l.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Threshold: {Math.round(editThreshold * 100)}%
                </label>
                <input
                  type="range"
                  min="0.5"
                  max="0.92"
                  step="0.02"
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(parseFloat(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-xs font-bold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
