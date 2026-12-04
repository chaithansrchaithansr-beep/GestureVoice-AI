import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  Bot,
  Camera,
  FolderHeart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlusCircle,
  Settings,
  ShieldAlert,
  WifiOff,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { BrandLogo } from "../components/BrandLogo";
import { SUPPORTED_LANGUAGES } from "../utils/languages";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/live", label: "Live Recognition", icon: Camera },
  { to: "/create-gesture", label: "Create Gesture", icon: PlusCircle },
  { to: "/library", label: "Gesture Library", icon: FolderHeart },
  { to: "/text-to-voice", label: "Text to Voice", icon: MessageSquareText },
  { to: "/assistant", label: "AI Assistant", icon: Bot },
  { to: "/emergency", label: "Emergency SOS", icon: ShieldAlert, danger: true },
  { to: "/settings", label: "Profile & Settings", icon: Settings },
];

export const AppLayout: React.FC = () => {
  const { user, settings, logout, gestures, updateSettings } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const trainedCount = gestures.filter((g) => g.is_trained).length;

  const handleLogout = () => {
    logout();
    navigate("/auth");
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Mobile top bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-[#050b1d]/90 backdrop-blur-xl sticky top-0 z-40">
        <BrandLogo size="sm" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/emergency")}
            className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <ShieldAlert className="w-4 h-4" />
            SOS
          </button>
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/60 text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? "fixed inset-0 z-50 flex" : "hidden"
        } lg:static lg:flex lg:w-72 lg:shrink-0 flex-col bg-[#060c1f]/95 lg:bg-[#060c1f]/75 border-r border-slate-800/70 backdrop-blur-2xl`}
      >
        <div className="p-5 flex items-center justify-between border-b border-slate-800/70">
          <BrandLogo size="md" />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? item.danger
                        ? "bg-rose-500/20 text-rose-200 border border-rose-500/40 shadow-lg shadow-rose-950/30"
                        : "bg-gradient-to-r from-sky-500/20 to-violet-500/20 text-white border border-sky-400/35 shadow-lg shadow-sky-950/30"
                      : item.danger
                      ? "text-rose-300/85 hover:bg-rose-500/10 hover:text-rose-200"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/70 space-y-3">
          {/* Quick Global Language & Voice Gender Switcher */}
          {settings && (
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-3 py-2.5 space-y-2">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Active Voice Language
                </label>
                <select
                  aria-label="Global output language"
                  value={settings.preferred_language}
                  onChange={(e) => void updateSettings({ preferred_language: e.target.value })}
                  className="w-full bg-transparent text-xs font-semibold text-sky-300 outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-slate-950 text-white">
                      {l.name} ({l.native_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                {(["female", "male"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => void updateSettings({ preferred_voice_gender: g })}
                    className={`flex-1 py-1 rounded-lg text-[11px] font-semibold capitalize transition ${
                      settings.preferred_voice_gender === g
                        ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                        : "bg-slate-950/60 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {g} Voice
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live AI & Offline Status Pill */}
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-3.5 py-2.5 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-300">
              {settings?.offline_mode ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  Offline Recognition
                </>
              ) : (
                <>
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  AI Engine Ready
                </>
              )}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-semibold">
              {trainedCount} trained
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {user?.profile?.display_name || user?.full_name || "User"}
              </p>
              <p className="text-xs text-slate-400 truncate">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="p-2 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto bg-neural-grid">
        <Outlet />
      </main>
    </div>
  );
};
