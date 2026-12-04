import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Lightbulb, PlusCircle, Send, Sparkles, Volume2 } from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { speakMessage } from "../utils/speech";

interface SuggestedGesture {
  name: string;
  category: string;
  message: string;
  gesture_tip: string;
}

interface AssistantPayload {
  reply: string;
  suggested_gestures: SuggestedGesture[];
  recording_tips: string[];
  quick_phrases: string[];
}

export const AssistantPage: React.FC = () => {
  const { settings } = useAuth();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState("all");
  const [data, setData] = useState<AssistantPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get<{
        suggested_gestures: SuggestedGesture[];
        recording_tips: string[];
        quick_phrases: string[];
      }>("/assistant/presets")
      .then((res) =>
        setData({
          reply:
            "Hello! I can help you pick useful daily gestures, craft clear messages, optimize your camera recordings, and configure voices.",
          ...res,
        })
      )
      .catch(() => {});
  }, []);

  const ask = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q) return;
    setLoading(true);
    try {
      const res = await api.post<AssistantPayload>("/assistant/suggest", {
        prompt: q,
        context_category: category,
      });
      setData(res);
      if (!customPrompt) setPrompt("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
          <Bot className="w-7 h-7 text-sky-400" /> AI Communication Assistant
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Dedicated helper for creating gestures, improving landmark accuracy, and choosing voices.
        </p>
      </div>

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            "Suggest daily food and water gestures",
            "How can I improve gesture recording accuracy?",
            "Help me configure Kannada or Hindi voice output",
            "How do emergency SOS gestures work?",
          ].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-xs text-sky-200 hover:border-sky-400/50 transition"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
          className="flex flex-wrap gap-2.5"
        >
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          >
            <option value="all">All Needs</option>
            <option value="food">Food & Water</option>
            <option value="health">Health & Care</option>
            <option value="family">Family</option>
            <option value="travel">Travel</option>
            <option value="emotions">Emotions</option>
          </select>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask how to record a gesture, what phrases to add, or how to tune languages..."
            className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> Ask
          </button>
        </form>

        {data && (
          <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sm text-slate-100 leading-relaxed">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300 mb-1">
              <Sparkles className="w-3.5 h-3.5" /> Assistant Guidance
            </span>
            <p>{data.reply}</p>
          </div>
        )}
      </GlassCard>

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-lg font-bold text-white">Recommended Gesture Ideas</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {data.suggested_gestures.map((g) => (
                <GlassCard key={g.name} hoverable className="flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-white">{g.name}</h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 capitalize">
                        {g.category}
                      </span>
                    </div>
                    <p className="text-sm text-sky-200 mt-1">“{g.message}”</p>
                    <p className="text-xs text-slate-400 mt-2">{g.gesture_tip}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/create-gesture?templateName=${encodeURIComponent(
                            g.name
                          )}&templateMsg=${encodeURIComponent(
                            g.message
                          )}&templateCat=${encodeURIComponent(g.category)}`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/35 text-xs font-semibold text-sky-200 inline-flex items-center gap-1"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> Record This Gesture
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        speakMessage({
                          text: g.message,
                          language: settings?.preferred_language || "en",
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Hear
                    </button>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>

          <GlassCard className="space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-400" /> Recording Best Practices
            </h2>
            <ul className="space-y-2.5 text-xs text-slate-300 list-disc pl-4">
              {data.recording_tips.map((tip, i) => (
                <li key={i} className="leading-relaxed">
                  {tip}
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
