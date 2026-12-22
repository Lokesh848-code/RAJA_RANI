"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { callServer } from "@/lib/api";

export interface User {
  id: string;
  username: string;
  email: string;
  playerCode: string;
  avatar: string;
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
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  stats: null,
  loading: true,
  login: () => {},
  logout: async () => {},
  refreshProfile: async () => {},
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

  const refreshProfile = useCallback(async () => {
    try {
      const res = await callServer("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setUser(data.user);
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
    <AuthContext.Provider value={{ user, stats, loading, login, logout, refreshProfile }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
