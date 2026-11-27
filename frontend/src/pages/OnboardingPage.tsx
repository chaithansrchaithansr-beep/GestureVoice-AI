import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Camera, Hand, Languages, Volume2 } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { GlassCard } from "../components/GlassCard";
import { ThreeNeuralWave } from "../components/ThreeNeuralWave";
import { useAuth } from "../context/AuthContext";

const STEPS = [
  {
    num: "01",
    title: "Create your own gestures.",
    desc: "Perform hand signs or upper-body movements that feel natural and comfortable for you.",
    icon: Hand,
    accent: "from-sky-500/25 to-blue-600/20 text-sky-300 border-sky-400/30",
  },
  {
    num: "02",
    title: "Teach the AI their meanings.",
    desc: "Record multiple examples, assign your message, and select your language and voice style.",
    icon: Languages,
    accent: "from-indigo-500/25 to-violet-600/20 text-indigo-300 border-indigo-400/30",
  },
  {
    num: "03",
    title: "Perform gestures in front of the camera.",
    desc: "On-device MediaPipe tracking detects normalized hand & pose landmarks in real time.",
    icon: Camera,
    accent: "from-violet-500/25 to-fuchsia-600/20 text-violet-300 border-violet-400/30",
  },
  {
    num: "04",
    title: "Let AI speak for you.",
    desc: "GESTUREVOICE AI translates and speaks your message aloud clearly in your chosen language.",
    icon: Volume2,
    accent: "from-emerald-500/20 to-teal-600/20 text-emerald-300 border-emerald-400/30",
  },
];

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="relative min-h-screen flex flex-col justify-between px-4 sm:px-8 py-8 overflow-hidden">
      <ThreeNeuralWave className="absolute -right-40 -top-24 w-[620px] h-[620px] opacity-40" />

      <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between">
        <BrandLogo size="md" />
        <button
          type="button"
          onClick={() => navigate(user ? "/dashboard" : "/auth")}
          className="px-4 py-2 rounded-xl border border-slate-700/80 bg-slate-900/70 text-sm text-slate-200 hover:border-sky-400/50 transition"
        >
          {user ? "Go to Dashboard" : "Sign In"}
        </button>
      </header>

      <main className="relative z-10 max-w-6xl w-full mx-auto my-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl"
        >
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-semibold uppercase tracking-wider">
            Personalized Assistive AI
          </span>
          <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
            Your Actions. Your Voice.{" "}
            <span className="bg-gradient-to-r from-sky-400 to-violet-400 bg-clip-text text-transparent">
              Your Freedom.
            </span>
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            Built for people who cannot speak or have difficulty speaking — teach the AI your own
            personal gestures, keep camera processing private on your device, and communicate across
            17 languages.
          </p>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * idx }}
              >
                <GlassCard hoverable className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div
                        className={`w-12 h-12 rounded-xl bg-gradient-to-br border flex items-center justify-center ${step.accent}`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold tracking-widest text-slate-500">
                        STEP {step.num}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-white">{step.title}</h2>
                    <p className="mt-2 text-sm text-slate-400 leading-relaxed">{step.desc}</p>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => navigate(user ? "/dashboard" : "/auth")}
            className="px-7 py-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 hover:brightness-110 text-white font-bold text-base shadow-xl shadow-sky-900/40 inline-flex items-center gap-2.5 transition"
          >
            Get Started
            <ArrowRight className="w-5 h-5" />
          </button>
          <span className="text-xs text-slate-400">
            Privacy-first: Landmarks extracted on-device. No raw video stored by default.
          </span>
        </div>
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto text-xs text-slate-500 flex flex-wrap justify-between gap-2">
        <span>GESTUREVOICE AI — Assistive Multimodal Communication</span>
        <span>Supports 17 Languages + Offline Gesture Recognition</span>
      </footer>
    </div>
  );
};
