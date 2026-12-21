"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { copyToClipboard } from "@/lib/clipboard";
import { AlertCircle, Check, Copy, Lock, Play, RefreshCw, Users } from "lucide-react";
import { DarbarShell, DarbarLoading } from "@/components/darbar/DarbarShell";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { RoyalButton } from "@/components/darbar/RoyalButton";
import { MandalaRing } from "@/components/darbar/ornaments";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";
import { PlayWithAiCard } from "@/components/bots/PlayWithAiCard";

export default function LobbyPage() {
  const { user, loading: authLoading, logout } = useAuth();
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
  const [error, setError] = useState("");

  // Matchmaking
  const [matchmakingSize, setMatchmakingSize] = useState<number | null>(null);
  const [inQueue, setInQueue] = useState(false);
  const [queueCount, setQueueCount] = useState(0);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  const fetchRooms = async () => {
    if (!user) return;
    setLoadingRooms(true);
    try {
      const res = await fetch("/api/rooms");
      const data = await res.json();
      if (data.success) {
        setPublicRooms(data.rooms);
        setActiveRoomCode(data.activeRoomCode ?? null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchRooms();
    }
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

  // Matchmaking Queue
  const toggleMatchmaking = async (size: number) => {
    if (!user) return;
    setError("");

    if (inQueue) {
      // Cancel
      await fetch("/api/matchmaking/cancel", {
        method: "POST",
      });
      setInQueue(false);
      setMatchmakingSize(null);
    } else {
      setInQueue(true);
      setMatchmakingSize(size);
      try {
        const res = await fetch("/api/matchmaking/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ groupSize: size }),
        });
        const data = await res.json();
        if (data.success && data.status) {
          setQueueCount(data.status.totalInQueue || 1);
        }
      } catch (err: any) {
        setError("Matchmaking error");
        setInQueue(false);
      }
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

  return (
    <DarbarShell user={user} onLogout={() => logout()} sound={sound} entrance variant="hall">
        <RoyalCrest />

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
        </div>

        {activeRoomCode && (
          <div className="darbar-return" role="status">
            <p>
              Your match in court <strong>{activeRoomCode}</strong> is still being played.
            </p>
            <Link href={`/game/${activeRoomCode}`} className="darbar-btn darbar-btn--decree">
              Return to your seat
            </Link>
          </div>
        )}

        {error && (
          <div className="darbar-alert" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="darbar-grid">
          {/* Top-left: Host a Match */}
          <RoyalCard
            index={2}
            className="darbar-slot-host"
            emblem="/images/darbar/emblem-palace.png"
            title="Host a Match"
            subtitle="Establish your own royal court."
            headingId="host-heading"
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
            onHover={() => sound.chime()}
          >
            {inQueue && (
              <div className="darbar-queue" role="status">
                <MandalaRing className="darbar-queue-ring" />
                <span className="darbar-shimmer-text">Searching for court rivals… ({queueCount})</span>
              </div>
            )}
            <div className="darbar-tiles">
              {[5, 6, 7].map((size) => {
                const queued = inQueue && matchmakingSize === size;
                return (
                  <RoyalButton
                    key={size}
                    variant="tile"
                    aria-pressed={queued}
                    className={queued ? "is-queued" : ""}
                    onClick={() => {
                      sound.chime(true);
                      toggleMatchmaking(size);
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
          <PlayWithAiCard index={6} onChime={sound.chime} />

          {/* Bottom-right: Open Royal Courts */}
          <RoyalCard
            index={5}
            className="darbar-slot-courts"
            emblem="/images/darbar/emblem-crown.png"
            title="Open Royal Courts"
            subtitle="Join a public court awaiting nobles."
            headingId="courts-heading"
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
