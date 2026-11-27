import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { ThreeNeuralWave } from "../components/ThreeNeuralWave";
import { useAuth } from "../context/AuthContext";

export const SplashPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setProgress((prev) => Math.min(100, prev + 16));
    }, 260);
    const timer = window.setTimeout(() => {
      navigate(user ? "/dashboard" : "/onboarding", { replace: true });
    }, 2200);
    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [navigate, user]);

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-6">
      <ThreeNeuralWave className="absolute inset-0 opacity-80" />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: "easeOut" }}
        className="relative z-10 flex flex-col items-center text-center max-w-xl"
      >
        <BrandLogo size="lg" animated />

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35 }}
          className="mt-6 text-xl sm:text-2xl font-semibold text-slate-100 tracking-tight"
        >
          Your Actions. Your Voice. Your Freedom.
        </motion.p>
        <p className="mt-2 text-sm text-slate-400">
          Giving every person a voice through personalized AI gesture recognition.
        </p>

        {/* Animated voice/gesture waveform bars */}
        <div className="mt-8 flex items-center gap-1.5 h-10" aria-hidden="true">
          {[0.4, 0.85, 0.6, 1, 0.72, 0.95, 0.5, 0.8, 0.45].map((h, i) => (
            <motion.span
              key={i}
              animate={{ scaleY: [0.35, h, 0.4] }}
              transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.08 }}
              className="w-1.5 h-8 rounded-full bg-gradient-to-t from-sky-500 to-violet-400 origin-center"
            />
          ))}
        </div>

        {/* Loading indicator */}
        <div className="mt-8 w-64">
          <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-violet-500"
              animate={{ width: `${progress}%` }}
              transition={{ ease: "easeOut", duration: 0.25 }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Initializing Neural Landmark Engine
            </span>
            <button
              type="button"
              onClick={() => navigate(user ? "/dashboard" : "/onboarding")}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium"
            >
              Continue <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
