"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { copyToClipboard } from "@/lib/clipboard";
import { AlertCircle, Check, CircleHelp, Copy, Lock, Play, RefreshCw, Users } from "lucide-react";
import { DarbarShell, DarbarLoading } from "@/components/darbar/DarbarShell";
import { RoyalHero } from "@/components/darbar/RoyalCrest";
import { RoyalCard, type CardFold } from "@/components/darbar/RoyalCard";
import { RoyalButton } from "@/components/darbar/RoyalButton";
import { MandalaRing } from "@/components/darbar/ornaments";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";
import { PlayWithAiCard } from "@/components/bots/PlayWithAiCard";
import { getPref } from "@/lib/prefs";
import { useMatchmaking } from "@/lib/useMatchmaking";
import { useMediaQuery } from "@/lib/useMediaQuery";

/** Players with this many matches behind them are not shown the tutorial unasked. */
const KNOWS_THE_GAME = 3;

export default function LobbyPage() {
  const { user, stats, loading: authLoading, logout } = useAuth();
  const sound = useDarbarSound();
  const [copiedCode, setCopiedCode] = useState(false);
  const [refreshSpin, setRefreshSpin] = useState(false);
  const router = useRouter();

  const [publicRooms, setPublicRooms] = useState<any[]>([]);
  /** A match still being played in which this player has a seat. */
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Form states
  const [joinCode, setJoinCode] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(5);
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  // The message sits above the cards, which may be scrolled past it
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  // Where the cards are stacked they sit behind square tiles, and one opens at a time
  const stacked = useMediaQuery("(max-width: 1023px)");
  const [openCard, setOpenCard] = useState<string | null>(null);
  const foldOf = (id: string, label: string, badge?: string): CardFold | undefined =>
    stacked
      ? {
          open: openCard === id,
          onToggle: () => {
            sound.chime(true);
            setError("");
            setOpenCard((now) => (now === id ? null : id));
          },
          label,
          badge,
        }
      : undefined;
  // The card just opened is brought into view, as it opens below the tiles
  useEffect(() => {
    const card = openCard && stacked && document.querySelector(`.darbar-slot-${openCard}`);
    if (!card) return;
    const { top, bottom, height } = card.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) return;
    card.scrollIntoView({
      block: height > window.innerHeight - 24 ? "start" : "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [openCard, stacked]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  // First visit: straight to the practice table, where the game is explained
  const [learning, setLearning] = useState(false);
  const isNewcomer = !!user && !!stats && stats.gamesPlayed < KNOWS_THE_GAME;
  useEffect(() => {
    if (!isNewcomer || getPref("rr-tutorial")) return;
    setLearning(true);
    router.push("/tutorial");
  }, [isNewcomer, router]);

  /** Refreshes the open courts, and answers with the match this player is still in, if any. */
  const fetchRooms = async (quiet = false): Promise<string | null> => {
    if (!user) return null;
    if (!quiet) setLoadingRooms(true);
    try {
      const res = await fetch("/api/rooms");
      const data = await res.json();
      if (data.success) {
        setPublicRooms(data.rooms);
        setActiveRoomCode(data.activeRoomCode ?? null);
        return data.activeRoomCode ?? null;
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRooms(false);
    }
    return null;
  };

  const matchmaking = useMatchmaking({
    onMatch: (roomCode) => {
      sound.chime(true);
      router.push(`/game/${roomCode}`);
    },
    onRefused: async (reason) => {
      // In a match already? The way back to it says more than an error would
      if (!(await fetchRooms(true))) setError(reason);
    },
  });

  useEffect(() => {
    if (!user) return;
    fetchRooms();
    // Coming back to this tab: a match may have begun or ended elsewhere
    const onReturn = () => {
      if (document.visibilityState === "visible") fetchRooms(true);
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [user?.id]);

  // Create Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setCreating(true);
    setError("");

    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxPlayers,
          isPrivate,
          targetScore: 3000,
          roundsToPlay: 5,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create room");
      }

      router.push(`/game/${data.roomCode}`);
    } catch (err: any) {
      setError(err.message || "Failed to create room");
      setCreating(false);
    }
  };

  // Join Room by Code
  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !joinCode.trim()) return;
    setJoining(true);
    setError("");

    try {
      const code = joinCode.trim().toUpperCase();
      const res = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to join room");
      }

      router.push(`/game/${code}`);
    } catch (err: any) {
      setError(err.message || "Room not found or cannot join");
      setJoining(false);
    }
  };

  // Play now: a table of AI players that begins as soon as this player sits down
  const playNow = async () => {
    if (!user || starting) return;
    sound.chime(true);
    setStarting(true);
    setError("");

    try {
      // A seat found by matchmaking later would pull the player out of this match
      await matchmaking.stop();
      const res = await fetch("/api/ai-matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "SOLO", maxPlayers: 5 }),
      });

      const data = await res.json();
      // A match began in another tab since this page loaded: offer the way back to it
      if (res.status === 409 && (await fetchRooms(true))) {
        setStarting(false);
        return;
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not start a match");
      }

      router.push(`/game/${data.roomCode}`);
    } catch (err: any) {
      setError(err.message || "Could not start a match");
      setStarting(false);
    }
  };

  const copyPlayerCode = async () => {
    if (!user) return;
    if (await copyToClipboard(user.playerCode)) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const refreshRooms = () => {
    sound.chime(true);
    setRefreshSpin(true);
    setTimeout(() => setRefreshSpin(false), 800);
    fetchRooms();
  };

  if (authLoading || !user) {
    return <DarbarLoading />;
  }
  if (learning) return <DarbarLoading text="Setting the practice table…" />;

  return (
    <DarbarShell user={user} onLogout={() => logout()} sound={sound} entrance variant="hall">
        <RoyalHero />

        {activeRoomCode ? (
          <div className="darbar-return" role="status">
            <p>
              Your match in court <strong>{activeRoomCode}</strong> is still being played.
            </p>
            <Link href={`/game/${activeRoomCode}`} className="darbar-btn darbar-btn--decree">
              Return to your seat
            </Link>
          </div>
        ) : (
          <div className="darbar-play darbar-rise" style={{ ["--i" as string]: 1 }}>
            <RoyalButton variant="decree" onClick={playNow} disabled={starting} aria-describedby="play-note">
              {starting ? <MandalaRing className="darbar-btn-spinner" /> : <Play aria-hidden="true" />}
              {starting ? "Setting the table…" : "Play now"}
            </RoyalButton>
            <p id="play-note">You and 4 AI players. No waiting.</p>
          </div>
        )}

        {error && (
          <div ref={alertRef} className="darbar-alert" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Welcome strip */}
        <div className="darbar-welcome darbar-rise" style={{ ["--i" as string]: 1 }}>
          <span className="darbar-welcome-text">
            Welcome, <strong>{user.username}</strong>
          </span>
          <button
            type="button"
            className="darbar-seal"
            onClick={copyPlayerCode}
            title="Copy your player code"
            aria-label={`Player code ${user.playerCode}. Copy to clipboard`}
          >
            <span className="darbar-seal-label">Player Code</span>
            <span className="darbar-seal-code">{user.playerCode}</span>
            {copiedCode ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <span className="sr-only" aria-live="polite">
            {copiedCode ? "Player code copied" : ""}
          </span>
          <Link href="/tutorial" className="darbar-howto">
            <CircleHelp className="w-4 h-4" aria-hidden="true" /> How to play
          </Link>
        </div>

        <div className="darbar-grid">
          {/* Top-left: Host a Match */}
          <RoyalCard
            index={2}
            className="darbar-slot-host"
            emblem="/images/darbar/emblem-palace.png"
            title="Host a Match"
            subtitle="Establish your own royal court."
            headingId="host-heading"
            fold={foldOf("host", "Host a Match")}
            onHover={() => sound.chime()}
          >
            <form onSubmit={handleCreateRoom} className="darbar-form">
              <div>
                <span id="player-count-label" className="darbar-label">
                  Player Count
                </span>
                <div className="darbar-seals" role="radiogroup" aria-labelledby="player-count-label">
                  {[5, 6, 7].map((num) => (
                    <RoyalButton
                      key={num}
                      variant="seal"
                      role="radio"
                      aria-checked={maxPlayers === num}
                      className={maxPlayers === num ? "is-active" : ""}
                      onClick={() => {
                        sound.chime();
                        setMaxPlayers(num);
                      }}
                    >
                      {num} Players
                    </RoyalButton>
                  ))}
                </div>
              </div>

              <label htmlFor="isPrivate" className="darbar-check">
                <input
                  type="checkbox"
                  id="isPrivate"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="sr-only"
                />
                <span className="darbar-check-box" aria-hidden="true" />
                <span>Make room private (code only)</span>
              </label>

              <RoyalButton type="submit" variant="decree" disabled={creating} onClick={() => sound.chime(true)}>
                {creating ? <MandalaRing className="darbar-btn-spinner" /> : <Play className="w-4 h-4" aria-hidden="true" />}
                Create Royal Room
              </RoyalButton>
            </form>
          </RoyalCard>

          {/* Top-right: Join Private Room */}
          <RoyalCard
            index={3}
            className="darbar-slot-join"
            emblem="/images/darbar/emblem-gate.png"
            title="Join Private Room"
            subtitle="Enter an existing kingdom."
            headingId="join-heading"
            fold={foldOf("join", "Join Room")}
            onHover={() => sound.chime()}
          >
            <form onSubmit={handleJoinByCode} className="darbar-form">
              <div>
                <label htmlFor="room-code" className="darbar-label">
                  6-Letter Room Code
                </label>
                <input
                  id="room-code"
                  type="text"
                  required
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. RAJA42"
                  autoComplete="off"
                  spellCheck={false}
                  className="darbar-input"
                />
              </div>

              <RoyalButton
                type="submit"
                variant="decree"
                disabled={joining || !joinCode.trim()}
                onClick={() => sound.chime(true)}
              >
                {joining ? <MandalaRing className="darbar-btn-spinner" /> : null}
                Enter Chamber
              </RoyalButton>
            </form>
          </RoyalCard>

          {/* Bottom-left: Quick Matchmaking */}
          <RoyalCard
            index={4}
            className="darbar-slot-match"
            emblem="/images/darbar/emblem-swords.png"
            title="Quick Matchmaking"
            subtitle="Compete with players across the kingdom in 5, 6, or 7-player variants."
            headingId="match-heading"
            fold={foldOf(
              "match",
              "Quick Match",
              matchmaking.found ? "Ready!" : matchmaking.size ? `${matchmaking.waiting} of ${matchmaking.size}` : undefined
            )}
            onHover={() => sound.chime()}
          >
            {matchmaking.size && (
              <div className="darbar-queue" role="status">
                <MandalaRing className="darbar-queue-ring" />
                <span className="darbar-shimmer-text">
                  {matchmaking.found
                    ? "Your rivals are here! To the table…"
                    : `Searching for court rivals… (${matchmaking.waiting} of ${matchmaking.size})`}
                </span>
              </div>
            )}
            <div className="darbar-tiles">
              {[5, 6, 7].map((size) => {
                const queued = matchmaking.size === size;
                return (
                  <RoyalButton
                    key={size}
                    variant="tile"
                    aria-pressed={queued}
                    className={queued ? "is-queued" : ""}
                    disabled={matchmaking.found}
                    onClick={() => {
                      sound.chime(true);
                      setError("");
                      if (queued) matchmaking.stop();
                      else matchmaking.start(size);
                    }}
                  >
                    {queued && <MandalaRing className="darbar-tile-ring" />}
                    <span className="darbar-tile-title">{size}-Player Match</span>
                    <span className="darbar-tile-sub">{queued ? "Cancel Queue" : "Find Match"}</span>
                  </RoyalButton>
                );
              })}
            </div>
          </RoyalCard>

          {/* Play with AI Bots: solo or mixed with friends */}
          <PlayWithAiCard index={6} onChime={sound.chime} fold={foldOf("ai", "AI Bots")} />

          {/* Bottom-right: Open Royal Courts */}
          <RoyalCard
            index={5}
            className="darbar-slot-courts"
            emblem="/images/darbar/emblem-crown.png"
            title="Open Royal Courts"
            subtitle="Join a public court awaiting nobles."
            headingId="courts-heading"
            fold={foldOf("courts", "Open Courts", publicRooms.length ? `${publicRooms.length} open` : undefined)}
            onHover={() => sound.chime()}
            action={
              <RoyalButton
                variant="medallion"
                onClick={refreshRooms}
                disabled={loadingRooms}
                aria-label="Refresh open courts"
                className="darbar-refresh"
              >
                <RefreshCw className={`w-4 h-4 ${loadingRooms || refreshSpin ? "darbar-spin" : ""}`} aria-hidden="true" />
              </RoyalButton>
            }
          >
            {loadingRooms ? (
              <div className="darbar-courts-empty">
                <MandalaRing className="darbar-queue-ring" />
                <span className="darbar-shimmer-text">Summoning the courts…</span>
              </div>
            ) : publicRooms.length === 0 ? (
              <div className="darbar-courts-empty">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/darbar/emblem-crown.png" alt="" className="darbar-empty-crown" width={72} height={56} />
                <p>No public courts currently open.</p>
                <p className="darbar-muted">Host your own match or queue in matchmaking above!</p>
              </div>
            ) : (
              <ul className="darbar-courts" aria-label="Open courts">
                {publicRooms.map((room) => (
                  <li key={room.roomCode} className="darbar-court-row">
                    <div className="darbar-court-info">
                      <div className="darbar-court-name">
                        {room.isPrivate && <Lock className="w-3.5 h-3.5" aria-label="Private" />}
                        <span>Court of {room.hostUsername}</span>
                        <span className="darbar-court-code">{room.roomCode}</span>
                      </div>
                      <div className="darbar-court-slots" aria-label={`${room.currentPlayers} of ${room.maxPlayers} seats filled`}>
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="darbar-pips" aria-hidden="true">
                          {Array.from({ length: room.maxPlayers }, (_, i) => (
                            <span key={i} className={i < room.currentPlayers ? "is-filled" : ""} />
                          ))}
                        </span>
                        <span>
                          {room.currentPlayers}/{room.maxPlayers}
                        </span>
                      </div>
                    </div>
                    <RoyalButton
                      variant="decree"
                      className="darbar-btn--small"
                      onClick={() => {
                        sound.chime(true);
                        router.push(`/game/${room.roomCode}`);
                      }}
                    >
                      Join Court
                    </RoyalButton>
                  </li>
                ))}
              </ul>
            )}
          </RoyalCard>
        </div>
    </DarbarShell>
  );
}
