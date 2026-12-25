"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/hooks/useSocket";
import { DarbarLoading } from "@/components/darbar/DarbarShell";
import { darbarFontVars } from "@/components/darbar/fonts";
import { CourtHall, useHallMode } from "@/components/hall/CourtHall";
import { QuickLines } from "@/components/hall/QuickLines";
import { dockHeight } from "@/components/hall/dockHeight";
import { RoundScroll } from "@/components/hall/RoundScroll";
import { SwapNotice, swapOf, type ChitSwap } from "@/components/hall/SwapNotice";
import { Coronation, rankPlayers } from "@/components/hall/Coronation";
import "./darbar-game.css";
import "@/components/hall/hall.css";
import {
  RoomStateView,
  PrivateChitData,
  GameRole,
  DEFAULT_ROLE_CONFIGS,
} from "@raja-rani/shared";
import { copyToClipboard } from "@/lib/clipboard";
import { OrigamiChit3D } from "@/components/game/OrigamiChit3D";
import { PlayerAvatar, avatarOf } from "@/components/avatar/PlayerAvatar";
import { AvatarPicker } from "@/components/avatar/AvatarPicker";
import { BotCrest } from "@/components/bots/BotCrest";
import { WaitingRoomBots } from "@/components/bots/WaitingRoomBots";
import { RoleClimaxOverlay3D, ClimaxType } from "@/components/game/RoleClimaxOverlay3D";
import { PracticeCourt } from "@/components/tutorial/PracticeCourt";
import { sounds } from "@/lib/soundEffects";
import type { KulukkalShuffle3DProps } from "@/components/game/KulukkalShuffle3D";

// three.js is only loaded in the browser, and only once a game is running
const KulukkalShuffle3D = dynamic<KulukkalShuffle3DProps>(
  () => import("@/components/game/KulukkalShuffle3D"),
  { ssr: false }
);

const PHASE_LABELS: Record<string, string> = {
  LOBBY: "Lobby",
  STARTING: "Starting",
  SHUFFLING: "Kulukkal",
  CHIT_PICKING: "Royal Reveal",
  GUESSING_PHASE: "Royal Hunt",
  ROUND_RESULTS: "Results",
  MATCH_FINISHED: "Finished",
};

const formatTime = (ts: string) => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};
import { Bot, Check, CircleHelp, Copy, Crown, LogOut, MessageSquare, Send, Trophy, Volume2, VolumeX, X } from "lucide-react";

export default function GameScreen() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const { user } = useAuth();
  const hallMode = useHallMode();
  const { socket, connected } = useSocket();
  const router = useRouter();

  const [roomState, setRoomState] = useState<RoomStateView | null>(null);
  const [myChit, setMyChit] = useState<PrivateChitData | null>(null);
  const [messages, setMessages] = useState<Array<{ userId: string; username: string; message: string; timestamp: string }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [isChitFlipped, setIsChitFlipped] = useState(false);

  // 3D Animation States
  const [activeKulukkal, setActiveKulukkal] = useState<Omit<KulukkalShuffle3DProps, "onDone" | "myUserId" | "mode"> | null>(null);
  const lastKulukkalRound = useRef<string | null>(null);
  const lastClimaxRound = useRef<number | null>(null);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [turnDeadline, setTurnDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [climaxType, setClimaxType] = useState<ClimaxType>(null);
  const myChitRole = useRef<GameRole | null>(null);
  /** Words hanging over each speaker's head, by user id. */
  const [speech, setSpeech] = useState<Record<string, string>>({});
  const speechTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [swapNotice, setSwapNotice] = useState<string | null>(null);
  const [chitSwap, setChitSwap] = useState<ChitSwap | null>(null);
  /** The last wrong guess announced; undefined until the first room state arrives. */
  const lastSwapKey = useRef<string | null | undefined>(undefined);
  const [climaxAvatar, setClimaxAvatar] = useState<string>();
  const [climaxMessage, setClimaxMessage] = useState<string | undefined>(undefined);
  const [isMuted, setIsMuted] = useState(() => sounds.getMuted());
  const [chitOpen, setChitOpen] = useState(false);
  const [drawer, setDrawer] = useState<"standings" | "chat" | "bots" | "portrait" | null>(null);
  const [unread, setUnread] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const chatEnd = useRef<HTMLLIElement>(null);
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;

  // Kulukkal: a synced 3D shuffle plays before every round
  useEffect(() => {
    if (!roomState) return;
    if (roomState.state === "SHUFFLING" && roomState.kulukkal) {
      const key = `${roomState.kulukkal.round}:${roomState.kulukkal.seed}`;
      if (lastKulukkalRound.current !== key) {
        lastKulukkalRound.current = key;
        // Previous round's chit is back in the bowl
        setMyChit(null);
        myChitRole.current = null;
        setSwapNotice(null);
        setIsChitFlipped(false);
        setChitOpen(false);
        setClimaxType(null);
        setActiveKulukkal({
          round: roomState.kulukkal.round,
          seed: roomState.kulukkal.seed,
          durationMs: roomState.kulukkal.durationMs,
          remainingMs: roomState.kulukkal.remainingMs,
          seats: roomState.players.map((p) => ({ userId: p.userId, username: p.username })),
          courtSize: roomState.maxPlayers,
        });
      }
    } else if (roomState.state === "LOBBY" || roomState.state === "MATCH_FINISHED") {
      setActiveKulukkal(null);
    }
  }, [roomState]);

  // Round results climax: once per round
  useEffect(() => {
    if (roomState?.state !== "ROUND_RESULTS" || lastClimaxRound.current === roomState.currentRound) return;
    lastClimaxRound.current = roomState.currentRound;
    setChitOpen(false);
    const chor = roomState.players.find((p) => p.userId === roomState.chorPlayerId);
    const catcher = roomState.players.find((p) => p.userId === roomState.mantriPlayerId);
    setClimaxAvatar(chor && avatarOf(chor));
    setClimaxMessage(`${catcher?.username ?? "The court"} found the Chor! ${chor?.username ?? "The thief"} is under arrest!`);
    setClimaxType("THIEF_CAPTURED");
  }, [roomState]);

  useEffect(() => {
    if (!swapNotice) return;
    const id = setTimeout(() => setSwapNotice(null), 6000);
    return () => clearTimeout(id);
  }, [swapNotice]);

  // A wrong guess by anyone: tell the whole court who swapped chits
  useEffect(() => {
    if (!roomState) return;
    const swap = swapOf(roomState);
    const joining = lastSwapKey.current === undefined;
    if (roomState.state !== "GUESSING_PHASE") {
      lastSwapKey.current = null;
      setChitSwap(null);
      return;
    }
    if (!swap || swap.key === lastSwapKey.current) {
      lastSwapKey.current ??= null;
      return;
    }
    lastSwapKey.current = swap.key;
    // Someone returning mid-round should not see an old swap replayed
    if (!joining) setChitSwap(swap);
  }, [roomState]);

  const shownSwap = activeKulukkal ? null : chitSwap;
  useEffect(() => {
    if (!shownSwap) return;
    sounds.playCardSwap();
    const id = setTimeout(() => setChitSwap(null), 5800);
    return () => clearTimeout(id);
  }, [shownSwap]);

  // Keep the newest whisper in view
  useEffect(() => {
    if (drawer === "chat") chatEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, drawer]);

  // Turn countdown
  useEffect(() => {
    if (!turnDeadline) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [turnDeadline]);

  // Esc closes whatever is open on top of the hall
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setChitOpen(false);
      setDrawer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The practice table must never cost anyone their turn
  const myTurn = !!user && roomState?.currentGuesserId === user.id;
  const closeTutorial = useCallback(() => setTutorialOpen(false), []);
  useEffect(() => {
    if (myTurn) closeTutorial();
  }, [myTurn, closeTutorial]);
  // Shuffles and grand moments missed meanwhile are not replayed on return
  useEffect(() => {
    if (!tutorialOpen) return;
    return () => {
      setActiveKulukkal(null);
      setClimaxType(null);
    };
  }, [tutorialOpen]);

  const closeKulukkal = useCallback(() => setActiveKulukkal(null), []);
  const closeClimax = useCallback(() => setClimaxType(null), []);

  const showError = useCallback((message: string) => {
    setErrorMsg(message);
    if (errorTimer.current) clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setErrorMsg(""), 4000);
  }, []);

  useEffect(() => {
    if (!socket || !roomCode || !user) return;

    const join = () => socket.emit("room:join", roomCode.toUpperCase());
    join();
    // Re-enter the court automatically after a network drop
    socket.on("connect", join);

    socket.on("room:state", (state) => {
      setRoomState(state);
      setTurnDeadline(state.turnEndsInMs !== undefined ? Date.now() + state.turnEndsInMs : null);
    });

    socket.on("room:left", () => {
      router.push("/lobby");
    });

    socket.on("game:chit-assigned", (chit) => {
      // A different chit mid-round means a wrong guess swapped it
      if (myChitRole.current && myChitRole.current !== chit.role) {
        setSwapNotice(`Your chit was swapped! You now hold the ${DEFAULT_ROLE_CONFIGS[chit.role].name}.`);
        setIsChitFlipped(false);
        setChitOpen(false);
      }
      myChitRole.current = chit.role;
      setMyChit(chit);
    });

    socket.on("room:chat", (msg) => {
      setMessages((prev) => [...prev.slice(-30), msg]);
      if (drawerRef.current !== "chat" && msg.userId !== user.id) setUnread(true);
      // Newest last: phones only have room for one speaker at a time
      setSpeech(({ [msg.userId]: _before, ...rest }) => ({ ...rest, [msg.userId]: msg.message }));
      clearTimeout(speechTimers.current[msg.userId]);
      speechTimers.current[msg.userId] = setTimeout(
        () => setSpeech(({ [msg.userId]: _said, ...rest }) => rest),
        3500 + Math.min(3500, msg.message.length * 45)
      );
    });

    socket.on("error:message", (err) => {
      showError(err.message);
    });

    const timers = speechTimers.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
      socket.off("connect", join);
      socket.off("room:left");
      socket.off("room:state");
      socket.off("game:chit-assigned");
      socket.off("room:chat");
      socket.off("error:message");
    };
  }, [socket, roomCode, user, router, showError]);

  const copyRoomCode = async () => {
    if (!roomState) return;
    await copyToClipboard(roomState.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleReady = () => {
    socket?.emit("room:toggle-ready");
  };

  const handleStartGame = () => {
    socket?.emit("room:start-game");
  };

  const handleRevealRoyal = () => {
    const roleName = myChit ? DEFAULT_ROLE_CONFIGS[myChit.role].name : "Royal";
    setClimaxType("CROWN_DESCEND");
    setClimaxAvatar(user ? avatarOf(user) : undefined);
    setClimaxMessage(`${user?.username ?? "A royal"} reveals as the ${roleName}!`);
    socket?.emit("game:reveal-royal");
  };

  const handleToggleMute = () => {
    const muted = sounds.toggleMute();
    setIsMuted(muted);
  };

  const handleMakeGuess = (suspectId: string) => {
    socket?.emit("game:make-guess", suspectId);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socket) return;
    socket.emit("room:send-chat", chatInput.trim());
    setChatInput("");
  };

  const handleRematch = () => {
    socket?.emit("game:rematch-request");
  };

  const handleLeave = () => {
    if (roomState && roomState.state !== "LOBBY" && roomState.state !== "MATCH_FINISHED") {
      if (!window.confirm("Leave the match? The court will play your turns until you return.")) return;
    }
    socket?.emit("room:leave");
    router.push("/lobby");
  };

  if (!roomState) {
    return <DarbarLoading text={`Entering Court #${roomCode}…`} />;
  }

  const isHost = roomState.hostId === user?.id;
  const isMyTurnToReveal = roomState.state === "CHIT_PICKING" && roomState.currentGuesserId === user?.id;
  const isMyTurnToGuess = roomState.state === "GUESSING_PHASE" && roomState.currentGuesserId === user?.id;
  const roleName = (role?: GameRole) => (role ? DEFAULT_ROLE_CONFIGS[role].name : "");
  const currentGuesserPlayer = roomState.players.find((p) => p.userId === roomState.currentGuesserId);
  const turnSecondsLeft =
    turnDeadline !== null ? Math.max(0, Math.ceil((turnDeadline - now) / 1000)) : null;
  const me = roomState.players.find((p) => p.userId === user?.id);
  const inLobby = roomState.state === "LOBBY";
  const seatsLeft = roomState.maxPlayers - roomState.players.length;
  const finished = roomState.state === "MATCH_FINISHED";

  const openChit = () => {
    sounds.playWaxCrack();
    sounds.playPaperRustle();
    setIsChitFlipped(true);
    setChitOpen(true);
  };
  const toggleDrawer = (which: "standings" | "chat" | "bots" | "portrait") => {
    if (which === "chat") setUnread(false);
    setDrawer((d) => (d === which ? null : which));
  };

  const guide = () => {
    if (swapNotice) return <strong>{swapNotice}</strong>;
    if (inLobby) {
      if (roomState.gathering) return "The match begins as soon as everyone has arrived.";
      if (seatsLeft > 0) {
        return (
          <>
            {seatsLeft} seat{seatsLeft === 1 ? "" : "s"} still empty. Share the code <strong>{roomState.roomCode}</strong>
            {isHost ? ", or seat AI bots." : "."}
          </>
        );
      }
      return isHost ? "The court is full. Begin when you are ready." : "The court is full. The host will begin the match.";
    }
    if (!myChit) return "The chits are on their way to every seat…";
    const target = <strong>{roleName(roomState.currentTargetRole)}</strong>;
    if (isMyTurnToReveal) return <>You are the {roleName(myChit.role)}. Reveal yourself to the court.</>;
    if (roomState.state === "CHIT_PICKING") return "Waiting for the Raja to reveal himself.";
    if (isMyTurnToGuess) return <>Find the {target}: name one of the glowing players. A wrong guess swaps your chits.</>;
    if (roomState.state === "GUESSING_PHASE") {
      return (
        <>
          {currentGuesserPlayer?.username} the {roleName(roomState.currentGuesserRole)} is hunting the {target}.
          {myChit.role === roomState.currentTargetRole && " That's you. Stay calm…"}
        </>
      );
    }
    return "The round is settled.";
  };

  // The practice table stands in for this one; the match goes on behind it
  if (tutorialOpen) return <PracticeCourt onClose={closeTutorial} doneLabel="Back to the match" />;

  return (
    <div className={`darbar darbar-game hall ${darbarFontVars}`}>
      <CourtHall
        room={roomState}
        mode={hallMode}
        myUserId={user?.id}
        isMyTurnToGuess={isMyTurnToGuess}
        onAccuse={handleMakeGuess}
        onSeatBot={inLobby && isHost ? (seat) => socket?.emit("room:add-bot", { difficulty: "MEDIUM", seat }) : undefined}
        onRemoveBot={inLobby && isHost ? (id) => socket?.emit("room:remove-bot", id) : undefined}
        onStandIn={isHost ? (id) => socket?.emit("room:replace-with-bot", id) : undefined}
        focusTable={!!activeKulukkal}
        swap={shownSwap}
        speech={speech}
      >
        {/* The brass bowl stands on the painted table, in front of the far sofas */}
        {activeKulukkal && (
          <KulukkalShuffle3D
            key={`${activeKulukkal.round}:${activeKulukkal.seed}`}
            {...activeKulukkal}
            mode={hallMode}
            myUserId={user?.id}
            onDone={closeKulukkal}
          />
        )}
      </CourtHall>

      {shownSwap && (
        <SwapNotice key={shownSwap.key} swap={shownSwap} room={roomState} myUserId={user?.id} myRole={myChit?.role} />
      )}

      <div className="hall-top">
        <button type="button" className="hall-panel hall-code" onClick={copyRoomCode} title="Copy room code">
          <span>Room code</span>
          <b>{roomState.roomCode}</b>
          {copied ? <Check aria-label="Copied" /> : <Copy aria-label="Copy" />}
        </button>

        <div className="hall-panel hall-banner">
          <h1>
            {inLobby
              ? "The court assembles"
              : `Round ${roomState.currentRound} of ${roomState.totalRounds}: ${PHASE_LABELS[roomState.state] ?? roomState.state}`}
          </h1>
          <p aria-live="polite">
            {activeKulukkal
              ? "The chits are shaken before every round."
              : roomState.lastAnnouncement ||
                `${roomState.players.filter((p) => !roomState.gathering || p.isConnected).length} of ${roomState.maxPlayers} members have taken their seats.`}
          </p>
        </div>

        <div className="hall-panel hall-tools">
          {turnSecondsLeft !== null && !activeKulukkal && (
            <span className={`hall-timer ${turnSecondsLeft <= 5 ? "is-low" : ""}`} title="Time left for this turn">
              {turnSecondsLeft}s
            </span>
          )}
          {inLobby && me && (
            <button
              type="button"
              onClick={() => toggleDrawer("portrait")}
              aria-expanded={drawer === "portrait"}
              title="Your portrait"
              aria-label="Your portrait"
            >
              <PlayerAvatar avatar={me.avatar} username={me.username} className="hall-face hall-face--tool" />
            </button>
          )}
          {inLobby && isHost && (
            <button type="button" onClick={() => toggleDrawer("bots")} aria-expanded={drawer === "bots"} title="AI bots" aria-label="AI bots">
              <Bot />
            </button>
          )}
          <button type="button" onClick={() => toggleDrawer("standings")} aria-expanded={drawer === "standings"} title="Standings" aria-label="Standings">
            <Trophy />
          </button>
          <button
            type="button"
            className={unread ? "hall-dot" : ""}
            onClick={() => toggleDrawer("chat")}
            aria-expanded={drawer === "chat"}
            title="Court whispers"
            aria-label={unread ? "Court whispers, new messages" : "Court whispers"}
          >
            <MessageSquare />
          </button>
          <button type="button" onClick={() => setTutorialOpen(true)} title="How to play" aria-label="How to play">
            <CircleHelp />
          </button>
          <button type="button" onClick={handleToggleMute} title={isMuted ? "Turn sound on" : "Mute sound"} aria-label={isMuted ? "Turn sound on" : "Mute sound"}>
            {isMuted ? <VolumeX /> : <Volume2 />}
          </button>
          <button type="button" onClick={handleLeave} title="Leave room" aria-label="Leave room">
            <LogOut />
          </button>
        </div>
      </div>

      {(errorMsg || !connected) && (
        <div className="hall-panel hall-notice" role="alert">
          {errorMsg || "Connection lost. Reconnecting to the court…"}
        </div>
      )}

      {!activeKulukkal && !finished && (
        <div ref={dockHeight} className="hall-panel hall-dock">
          {myChit && !inLobby && (
            <button
              type="button"
              className="hall-mychit"
              onClick={openChit}
              aria-label={isChitFlipped ? `Your chit: ${roleName(myChit.role)}` : "Unfold your secret chit"}
            >
              {isChitFlipped ? (
                <>
                  <b>{roleName(myChit.role).split(" ")[0]}</b>
                  <small>{myChit.roleConfig.points} pts</small>
                </>
              ) : (
                <>
                  <Crown aria-hidden="true" />
                  <small>Your chit</small>
                </>
              )}
            </button>
          )}
          <p>{guide()}</p>
          {(isMyTurnToReveal || (inLobby && !roomState.gathering)) && (
            <div className="hall-dock-actions">
              {isMyTurnToReveal && (
                <button type="button" className="hall-btn hall-btn--gold" onClick={handleRevealRoyal}>
                  <Crown aria-hidden="true" /> Reveal the Raja
                </button>
              )}
              {inLobby && isHost && seatsLeft > 0 && (
                <button type="button" className="hall-btn" onClick={() => socket?.emit("room:fill-bots", "MEDIUM")}>
                  <Bot aria-hidden="true" /> Fill with AI
                </button>
              )}
              {inLobby && isHost && (
                <button type="button" className="hall-btn hall-btn--gold" onClick={handleStartGame} disabled={seatsLeft > 0}>
                  Start match
                </button>
              )}
              {inLobby && !isHost && (
                <button type="button" className="hall-btn hall-btn--gold" onClick={handleToggleReady}>
                  {me?.isReady ? "Not ready" : "Ready up"}
                </button>
              )}
            </div>
          )}
          <QuickLines room={roomState} myUserId={user?.id} onSay={(line) => socket?.emit("room:send-chat", line)} />
        </div>
      )}

      {roomState.state === "ROUND_RESULTS" && !climaxType && <RoundScroll room={roomState} myUserId={user?.id} />}

      {chitOpen && myChit && (
        <div className="hall-veil" role="dialog" aria-modal="true" aria-label="Your secret chit" onClick={() => setChitOpen(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <OrigamiChit3D
              chit={myChit}
              isUnfolded={isChitFlipped}
              onToggleUnfold={() => {
                setIsChitFlipped(!isChitFlipped);
                if (isChitFlipped) setChitOpen(false);
              }}
            />
            <button type="button" className="hall-btn hall-btn--gold" onClick={() => setChitOpen(false)}>
              Back to the court
            </button>
          </div>
        </div>
      )}

      {drawer && !finished && (drawer !== "portrait" || inLobby) && (
        <aside className={`hall-panel hall-drawer ${drawer === "portrait" ? "hall-drawer--wide" : ""}`}>
          <header>
            <h2>{{ chat: "Court whispers", bots: "AI bots", portrait: "Your portrait", standings: "Standings" }[drawer]}</h2>
            <button type="button" onClick={() => setDrawer(null)} aria-label="Close panel">
              <X />
            </button>
          </header>
          <div className="hall-drawer-body">
            {drawer === "bots" && isHost && <WaitingRoomBots room={roomState} socket={socket} />}
            {/* Joining again hands the new face to everyone in the room */}
            {drawer === "portrait" && <AvatarPicker onSaved={() => socket?.emit("room:join", roomState.roomCode)} />}
            {drawer === "standings" && (
              <ol className="hall-rows">
                {rankPlayers(roomState.players).map(({ player: p, rank }) => (
                  <li key={p.userId}>
                    <i>{rank}</i>
                    <PlayerAvatar avatar={p.avatar} username={p.username} className="hall-face" />
                    <b>
                      <span>{p.username}</span>
                      {p.isBot && <BotCrest difficulty={p.botDifficulty} standIn={p.isStandIn} />}
                    </b>
                    <strong>{p.score}</strong>
                  </li>
                ))}
              </ol>
            )}
            {drawer === "chat" && (
              <ul className="hall-chat">
                {messages.length === 0 && <li>No whispers yet. Say something to the court.</li>}
                {messages.map((m, idx) => (
                  <li key={`${m.timestamp}-${idx}`}>
                    <PlayerAvatar
                      avatar={roomState.players.find((p) => p.userId === m.userId)?.avatar}
                      username={m.username}
                      className="hall-face"
                    />
                    <div>
                      <b>{m.username}</b>
                      <time>{formatTime(m.timestamp)}</time>
                      <div>{m.message}</div>
                    </div>
                  </li>
                ))}
                <li ref={chatEnd} aria-hidden="true" style={{ padding: 0 }} />
              </ul>
            )}
          </div>
          {drawer === "chat" && (
            <form onSubmit={handleSendChat} className="hall-chat-form">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Whisper to the court"
                aria-label="Message"
                maxLength={100}
              />
              <button type="submit" className="hall-btn" aria-label="Send">
                <Send />
              </button>
            </form>
          )}
        </aside>
      )}

      {/* Crown drop, arrest and escape moments */}
      <RoleClimaxOverlay3D climaxType={climaxType} avatar={climaxAvatar} message={climaxMessage} onClose={closeClimax} />

      {finished && !climaxType && (
        <Coronation
          players={roomState.players}
          winnerId={roomState.winnerPlayerId}
          myUserId={user?.id}
          isHost={isHost}
          isPractice={roomState.isPractice}
          onRematch={handleRematch}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
