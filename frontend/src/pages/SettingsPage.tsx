import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Volume2,
} from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api, ApiError, resolveAssetUrl } from "../services/api";
import { VoiceProfile } from "../types";
import { SUPPORTED_LANGUAGES } from "../utils/languages";

export const SettingsPage: React.FC = () => {
  const { user, settings, refreshUser, updateSettings, logout } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.profile?.display_name || user?.full_name || "");
  const [bio, setBio] = useState(user?.profile?.bio || "");
  const [accessibilityNeeds, setAccessibilityNeeds] = useState(
    user?.profile?.accessibility_needs || ""
  );
  const [voiceProfiles, setVoiceProfiles] = useState<VoiceProfile[]>([]);
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileLang, setNewProfileLang] = useState("en");
  const [newProfileGender, setNewProfileGender] = useState("female");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadVoiceProfiles = () => {
    api.get<VoiceProfile[]>("/voice-profiles").then(setVoiceProfiles).catch(() => {});
  };

  useEffect(() => {
    loadVoiceProfiles();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    await api.put("/auth/profile", {
      display_name: displayName,
      bio,
      accessibility_needs: accessibilityNeeds,
    });
    await refreshUser();
    setNotice("Profile details saved.");
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.post("/auth/profile/avatar", fd);
      await refreshUser();
      setNotice("Profile picture updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Avatar upload failed.");
    }
  };

  const handleAddVoiceProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    await api.post("/voice-profiles", {
      profile_name: newProfileName.trim(),
      language: newProfileLang,
      voice_gender: newProfileGender,
      speech_rate: settings?.speech_rate ?? 1.0,
      speech_volume: settings?.speech_volume ?? 1.0,
      is_default: voiceProfiles.length === 0,
    });
    setNewProfileName("");
    loadVoiceProfiles();
  };

  const handleExportData = async () => {
    const data = await api.get<Record<string, unknown>>("/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gesturevoice-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post("/auth/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Password updated successfully.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update password.");
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        "Permanently delete your account, all saved gestures, and communication history? This cannot be undone."
      )
    ) {
      return;
    }
    await api.del("/auth/account");
    logout();
    navigate("/onboarding");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Profile & Settings</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure accessibility modes, privacy controls, voice profiles, and data exports.
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Card */}
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-bold text-white">Profile Details</h2>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden flex items-center justify-center text-lg font-bold text-sky-300">
              {user?.profile?.avatar_url ? (
                <img
                  src={resolveAssetUrl(user.profile.avatar_url)}
                  alt="Profile avatar"
                  className="w-full h-full object-cover"
                />
              ) : (
                (user?.full_name?.[0] || "G").toUpperCase()
              )}
            </div>
            <label className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-sky-400/50 text-xs font-semibold text-slate-200 cursor-pointer inline-flex items-center gap-2">
              <Upload className="w-3.5 h-3.5 text-sky-400" /> Upload Profile Picture
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} className="hidden" />
            </label>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Communication Notes / Bio</label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Optional note for caregivers or conversation partners"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Accessibility Needs</label>
              <input
                type="text"
                value={accessibilityNeeds}
                onChange={(e) => setAccessibilityNeeds(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-xs font-bold text-white"
            >
              Save Profile
            </button>
          </form>
        </GlassCard>

        {/* Language, Speech & Accessibility Toggles */}
        {settings && (
          <GlassCard className="space-y-4">
            <h2 className="text-lg font-bold text-white">Language, AI & Accessibility</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Default Language
                </label>
                <select
                  value={settings.preferred_language}
                  onChange={(e) => void updateSettings({ preferred_language: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.native_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Default Voice Gender
                </label>
                <select
                  value={settings.preferred_voice_gender}
                  onChange={(e) => void updateSettings({ preferred_voice_gender: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Speech Speed: {settings.speech_rate.toFixed(2)}x
                </label>
                <input
                  type="range"
                  min="0.6"
                  max="1.6"
                  step="0.05"
                  value={settings.speech_rate}
                  onChange={(e) => void updateSettings({ speech_rate: parseFloat(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Cooldown: {settings.cooldown_seconds.toFixed(1)}s
                </label>
                <input
                  type="range"
                  min="1.0"
                  max="6.0"
                  step="0.5"
                  value={settings.cooldown_seconds}
                  onChange={(e) =>
                    void updateSettings({ cooldown_seconds: parseFloat(e.target.value) })
                  }
                  className="w-full accent-violet-400"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              {[
                {
                  key: "accessibility_mode",
                  label: "Accessibility Mode (Extra-large buttons + simplified high contrast)",
                },
                { key: "high_contrast", label: "High Contrast Mode" },
                { key: "large_controls", label: "Extra-Large Interactive Controls" },
                { key: "mirror_camera", label: "Mirror Webcam Feed" },
                { key: "enable_pose_tracking", label: "Enable Upper-Body Pose Tracking" },
                { key: "offline_mode", label: "Offline Gesture Recognition Mode" },
                {
                  key: "family_mode_enabled",
                  label: "Family / Caregiver Mode (Allow family gesture configuration)",
                },
                {
                  key: "cloud_processing_consent",
                  label: "Explicit Consent for Cloud Translation/TTS APIs",
                },
              ].map((item) => {
                const checked = Boolean(settings[item.key as keyof typeof settings]);
                return (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 cursor-pointer text-xs text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      {item.key === "family_mode_enabled" && (
                        <Users className="w-3.5 h-3.5 text-sky-400" />
                      )}
                      {item.key === "cloud_processing_consent" && (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      {item.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        void updateSettings({ [item.key]: e.target.checked })
                      }
                      className="w-4 h-4 accent-sky-400"
                    />
                  </label>
                );
              })}
            </div>
          </GlassCard>
        )}

        {/* Multiple Voice Profiles */}
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-violet-400" /> Multiple Voice Profiles
          </h2>
          <form onSubmit={handleAddVoiceProfile} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="Profile name (e.g. Home Kannada)"
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <select
              value={newProfileLang}
              onChange={(e) => setNewProfileLang(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-xs font-bold text-sky-200 inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
            <div className="sm:col-span-4 flex items-center gap-3 text-xs text-slate-300">
              <span>Gender:</span>
              <select
                value={newProfileGender}
                onChange={(e) => setNewProfileGender(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
          </form>

          <div className="space-y-2">
            {voiceProfiles.map((vp) => (
              <div
                key={vp.id}
                className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-white">{vp.profile_name}</p>
                  <p className="text-slate-400">
                    {vp.language.toUpperCase()} • {vp.voice_gender} • {vp.speech_rate}x
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void updateSettings({
                        preferred_language: vp.language,
                        preferred_voice_gender: vp.voice_gender,
                        speech_rate: vp.speech_rate,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 font-semibold"
                  >
                    Activate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void api.del(`/voice-profiles/${vp.id}`).then(loadVoiceProfiles)
                    }
                    className="text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Security, Export & Account Deletion */}
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-sky-400" /> Security & Personal Data
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-2.5">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
            >
              Change Password
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleExportData()}
              className="px-4 py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-xs font-bold text-sky-200 inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" /> Export Personal Gesture Data (JSON)
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-200 inline-flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" /> Delete Account
            </button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
