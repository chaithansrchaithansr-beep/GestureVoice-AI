import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getAuthToken, setAuthToken } from "../services/api";
import { Gesture, User, UserSettings } from "../types";

interface AuthContextValue {
  user: User | null;
  settings: UserSettings | null;
  gestures: Gesture[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    preferred_language: string;
    accessibility_needs?: string;
  }) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshGestures: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const OFFLINE_GESTURES_KEY = "gesturevoice_offline_gestures_v1";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [gestures, setGestures] = useState<Gesture[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_GESTURES_KEY);
      return raw ? (JSON.parse(raw) as Gesture[]) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);

  const refreshGestures = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const list = await api.get<Gesture[]>("/gestures");
      setGestures(list);
      localStorage.setItem(OFFLINE_GESTURES_KEY, JSON.stringify(list));
    } catch {
      // Keep offline cache if network/server unreachable
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    if (!getAuthToken()) return;
    const s = await api.get<UserSettings>("/settings");
    setSettings(s);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getAuthToken()) {
      setUser(null);
      setSettings(null);
      return;
    }
    const me = await api.get<User>("/auth/me");
    setUser(me);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (getAuthToken()) {
          await Promise.all([refreshUser(), refreshSettings(), refreshGestures()]);
        }
      } catch {
        setAuthToken(null);
        if (mounted) {
          setUser(null);
          setSettings(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshUser, refreshSettings, refreshGestures]);

  useEffect(() => {
    const root = document.documentElement;
    const highContrast = Boolean(settings?.high_contrast || settings?.accessibility_mode);
    const largeControls = Boolean(settings?.large_controls || settings?.accessibility_mode);
    root.classList.toggle("a11y-high-contrast", highContrast);
    root.classList.toggle("a11y-large-controls", largeControls);
  }, [settings]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ access_token: string; user: User }>("/auth/login", {
      email,
      password,
    });
    setAuthToken(res.access_token);
    setUser(res.user);
    await Promise.all([refreshSettings(), refreshGestures()]);
  };

  const register = async (payload: {
    email: string;
    full_name: string;
    password: string;
    preferred_language: string;
    accessibility_needs?: string;
  }) => {
    const res = await api.post<{ access_token: string; user: User }>("/auth/register", payload);
    setAuthToken(res.access_token);
    setUser(res.user);
    await Promise.all([refreshSettings(), refreshGestures()]);
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
    setSettings(null);
  };

  const updateSettings = async (patch: Partial<UserSettings>) => {
    const updated = await api.put<UserSettings>("/settings", patch);
    setSettings(updated);
    return updated;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        gestures,
        loading,
        login,
        register,
        logout,
        refreshUser,
        refreshSettings,
        refreshGestures,
        updateSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
