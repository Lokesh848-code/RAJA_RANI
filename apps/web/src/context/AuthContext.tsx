"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { callServer } from "@/lib/api";

export interface User {
  id: string;
  username: string;
  email: string;
  playerCode: string;
  avatar: string;
  /** Known once the profile has loaded: whether the tutorial has opened for this account. */
  tutorialSeen?: boolean;
}

export interface PlayerStat {
  gamesPlayed: number;
  wins: number;
  losses: number;
  totalPoints: number;
  rating: number;
}

interface AuthContextType {
  user: User | null;
  stats: PlayerStat | null;
  loading: boolean;
  /** Call after a successful sign-in or registration (the server has set the session cookie). */
  login: (user: User) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Remembers on the account that the tutorial has opened, so it never opens unasked again. */
  markTutorialSeen: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  stats: null,
  loading: true,
  login: () => {},
  logout: async () => {},
  refreshProfile: async () => {},
  markTutorialSeen: () => {},
});

/**
 * Who is signed in. The session itself lives in an HttpOnly cookie that the
 * browser sends with every /api request; scripts never see it.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<PlayerStat | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  /** Whoever saw the tutorial during this visit, in case the server could not be told. */
  const taught = useRef<string | null>(null);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await callServer("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setUser(taught.current === data.user.id ? { ...data.user, tutorialSeen: true } : data.user);
          setStats(data.stats);
        }
      } else if (res.status === 401) {
        setUser(null);
        setStats(null);
      }
    } catch (err) {
      console.error("Auth check failed:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Earlier versions kept a copy of the session where scripts could read it
    try {
      localStorage.removeItem("session_token");
    } catch {
      /* storage unavailable */
    }
    refreshProfile();
  }, [refreshProfile]);

  const userId = user?.id;
  const markTutorialSeen = useCallback(() => {
    if (!userId || taught.current === userId) return;
    taught.current = userId;
    setUser((u) => u && { ...u, tutorialSeen: true });
    callServer("/api/players/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tutorialSeen: true }),
    }).catch(() => undefined);
  }, [userId]);

  const login = (newUser: User) => {
    setUser(newUser);
    refreshProfile();
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
    setStats(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider value={{ user, stats, loading, login, logout, refreshProfile, markTutorialSeen }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
