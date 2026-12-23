"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  DEFAULT_GAME_SETTINGS,
  DEFAULT_ROLE_CONFIGS,
  GAME_TIMINGS,
  ROLES_BY_PLAYER_COUNT,
  type GameRole,
  type PublicPlayerInfo,
  type RoomStateView,
} from "@raja-rani/shared";
import { ArrowLeft, ArrowRight, Check, CircleHelp, Crown, LogOut, MessageSquare, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { avatarOf } from "@/components/avatar/PlayerAvatar";
import { darbarFontVars } from "@/components/darbar/fonts";
import { OrigamiChit3D } from "@/components/game/OrigamiChit3D";
import { RoleClimaxOverlay3D, type ClimaxType } from "@/components/game/RoleClimaxOverlay3D";
import type { KulukkalShuffle3DProps } from "@/components/game/KulukkalShuffle3D";
import { CourtHall, useHallMode } from "@/components/hall/CourtHall";
import { QuickLines } from "@/components/hall/QuickLines";
import { RoundScroll } from "@/components/hall/RoundScroll";
import { SwapNotice, swapOf } from "@/components/hall/SwapNotice";
import { dockHeight } from "@/components/hall/dockHeight";
import { shortRole } from "@/components/hall/seating";
import { sounds } from "@/lib/soundEffects";
import "@/components/darbar/darbar.css";
import "@/app/game/[roomCode]/darbar-game.css";
import "@/components/hall/hall.css";
import "./practice.css";

// three.js is only loaded once the bowl is shaken
const KulukkalShuffle3D = dynamic<KulukkalShuffle3DProps>(
  () => import("@/components/game/KulukkalShuffle3D"),
  { ssr: false }
);

const art = (role: GameRole) => `/images/codex/characters/${role.toLowerCase()}.webp`;
const title = (role: GameRole) => shortRole(DEFAULT_ROLE_CONFIGS[role].name);
const worth = (role: GameRole) => DEFAULT_ROLE_CONFIGS[role].points;
const points = (role: GameRole) => worth(role).toLocaleString("en-IN");
const COURT = ROLES_BY_PLAYER_COUNT[5];

const ME = "me";
/** The four pretend players. Their portraits say nothing about their chits. */
const RIVALS = [
  { id: "arjun", name: "Arjun", avatar: "prince_1" },
  { id: "meera", name: "Meera", avatar: "rani_2" },
  { id: "kavin", name: "Kavin", avatar: "sipahi_4" },
  { id: "divya", name: "Divya", avatar: "rani_3" },
];
const nameOf = (id?: string | null) => RIVALS.find((r) => r.id === id)?.name ?? "You";

const BEATS = [
  "welcome",
  "titles",
  "bowl",
  "chit",
  "raja",
  "reveal",
  "guess",
  "swap",
  "found",
  "hunted",
  "hunt",
  "result",
  "tools",
  "finish",
] as const;
type Beat = (typeof BEATS)[number];
const at = (beat: Beat) => BEATS.indexOf(beat);
const BOWL_MS = 5000;

interface Scene {
  by: GameRole;
  heading: string;
  says: ReactNode;
  /** What the banner over the throne announces. */
  news: string;
  /** The gold button's words; "Next" unless given. */
  go?: string;
  /** Shown instead of the button while the player must touch the table. */
  hint?: string;
}

/**
 * The tutorial: one practice round at the real table, with the characters explaining
 * each move as it is made. It runs in the browser alone; no room, timer or score is
 * touched. The hall, bowl, chit, swap and score scroll are the ones a match uses,
 * fed with a scripted room. The first guess is always wrong and the second always
 * right, so that everyone meets both; the rest follows GameEngine's rules.
 */
export function PracticeCourt({ onClose, doneLabel = "Start playing" }: { onClose: () => void; doneLabel?: string }) {
  const { user, markTutorialSeen } = useAuth();
  const mode = useHallMode();
  const heading = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(0);
  /** The rival named by mistake (held the Mantri), then the one named rightly (held the Sipahi). */
  const [wrong, setWrong] = useState<string | null>(null);
  const [right, setRight] = useState<string | null>(null);
  const [peek, setPeek] = useState(false);
  const [climax, setClimax] = useState<ClimaxType>(null);
  /** The ready line the player tries out while they are being hunted. */
  const [said, setSaid] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sounds.getMuted());
  const beat: Beat = BEATS[index];

  // Seen once it has opened, so it never opens unasked again
  useEffect(() => markTutorialSeen(), [markTutorialSeen]);
  useEffect(() => {
    for (const role of ROLES_BY_PLAYER_COUNT[7]) new Image().src = art(role);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => heading.current?.focus({ preventScroll: true }), [index]);

  const go = (to: number) => {
    setPeek(false);
    setSaid(null);
    // Going back to a guess lets the player make it again
    if (to <= at("guess")) setWrong(null);
    if (to <= at("hunt")) setRight(null);
    setIndex(to);
  };
  // The bowl plays by itself, so Back passes over it
  const back = () => go(index - 1 === at("bowl") ? index - 2 : index - 1);
  const afterBowl = useCallback(() => setIndex((i) => (i === at("bowl") ? i + 1 : i)), []);
  const closeClimax = useCallback(() => setClimax(null), []);

  const openChit = () => {
    sounds.playWaxCrack();
    sounds.playPaperRustle();
    if (beat === "chit") go(at("raja"));
    else setPeek(true);
  };

  const next = () => {
    if (beat === "finish") return onClose();
    if (beat === "reveal") setClimax("CROWN_DESCEND");
    go(index + 1);
  };

  const name = (id: string) => {
    if (beat === "guess") {
      setWrong(id);
      sounds.playCardSwap();
    } else {
      setRight(id);
      setClimax("THIEF_CAPTURED");
    }
    setPeek(false);
    setIndex(index + 1);
  };

  // Who holds what: settled by the guesses, so the story always fits the player's choice
  const others = RIVALS.map((r) => r.id).filter((id) => id !== wrong);
  const rani = others[0];
  const chor = others.find((id) => id !== rani && id !== right);
  const myRole: GameRole = index >= at("swap") ? "MANTRI" : "RAJA";
  const holders: Partial<Record<GameRole, string | null | undefined>> = {
    RAJA: index >= at("swap") ? wrong : ME,
    RANI: rani,
    MANTRI: ME,
    SIPAHI: right,
    CHOR: chor,
  };
  /** How many titles, from the Raja down, are known to the court. */
  const shown =
    index < at("guess") ? 0 : index < at("found") ? 1 : index < at("hunt") ? 2 : index < at("result") ? 3 : COURT.length;
  const hunting = index >= at("guess") && index < at("result");
  const over = index >= at("result");
  const known = COURT.slice(0, shown);
  const seeker = hunting ? holders[COURT[shown - 1]] : beat === "reveal" ? ME : undefined;
  const target = hunting ? COURT[shown] : undefined;
  const roleOf = (id: string) => known.find((role) => holders[role] === id);
  const myGuess = beat === "guess" || beat === "hunt";

  const seat = (userId: string, username: string, avatar?: string): PublicPlayerInfo => ({
    userId,
    playerCode: "",
    username,
    avatar,
    isHost: userId === ME,
    isReady: true,
    isConnected: true,
    score: over ? worth(COURT.find((role) => holders[role] === userId) ?? "CHOR") : 0,
    revealedRole: roleOf(userId),
  });

  const room: RoomStateView = {
    roomCode: "",
    isPrivate: true,
    maxPlayers: COURT.length,
    hostId: ME,
    state: index <= at("bowl") ? "SHUFFLING" : over ? "ROUND_RESULTS" : hunting ? "GUESSING_PHASE" : "CHIT_PICKING",
    currentRound: 1,
    totalRounds: 1,
    targetScore: DEFAULT_GAME_SETTINGS.targetScore,
    players: [seat(ME, user?.username ?? "You", user?.avatar), ...RIVALS.map((r) => seat(r.id, r.name, r.avatar))],
    currentGuesserId: seeker ?? undefined,
    currentTargetRole: target,
    confirmedRoleUsers: known.map((role) => holders[role] ?? ""),
    clearedUserIds: beat === "swap" ? [ME] : [],
    guessCount: 1,
    lastGuess: beat === "swap" && wrong ? { guesserId: ME, suspectId: wrong, correct: false, targetRole: "RANI" } : undefined,
    mantriPlayerId: over ? right ?? undefined : undefined,
    chorPlayerId: over ? chor : undefined,
    roundScores: over
      ? Object.fromEntries(
          COURT.map((role) => [holders[role], { role, roundPoints: worth(role), totalScore: worth(role) }])
        )
      : undefined,
  };
  const swap = swapOf(room);

  const speech: Record<string, string> = {};
  if (beat === "found" && wrong) speech[wrong] = `${nameOf(rani)}, you are the Rani!`;
  if (beat === "hunted") {
    speech[rani] = said ? "Hmm… is that true?" : "Hmm… who is the Mantri?";
    // Last, because phones only show the newest speaker
    if (said) speech[ME] = said;
  }
  if (beat === "hunt") speech[rani] = "You are the Mantri!";

  const W = nameOf(wrong);
  const R = nameOf(rani);
  const scenes: Record<Beat, Scene> = {
    welcome: {
      by: "RAJA",
      heading: "Welcome to my court!",
      says: (
        <>
          This is the table where every game is played. <b>You sit here in front</b>, with four other players around you. Come, play
          one practice round with us.
        </>
      ),
      news: "Five players take their seats.",
      go: "Let’s play",
    },
    titles: {
      by: "RANI",
      heading: "Five secret titles",
      says: (
        <>
          Each title is written on a folded paper, a chit, and is worth points. Every player gets one. <b>The most points wins.</b>
        </>
      ),
      news: "Five players take their seats.",
      go: "Shake the bowl",
    },
    bowl: {
      by: "RANI",
      heading: "Kulukkal!",
      says: <>The chits are shaken in the bowl before every round. Then one flies to each player. Watch yours!</>,
      news: "The chits are shaken before every round.",
      hint: "Watch the bowl",
    },
    chit: {
      by: "RANI",
      heading: "Your chit is here",
      says: (
        <>
          Press <b>Your chit</b> to open it. Only you can see what is written inside.
        </>
      ),
      news: "Chits distributed! The Raja must reveal himself.",
      hint: "Press Your chit",
    },
    raja: {
      by: "RANI",
      heading: "You are the Raja!",
      says: (
        <>
          That is worth <b>{points("RAJA")} points</b>, the highest of all. Nobody else has seen it yet.
        </>
      ),
      news: "Chits distributed! The Raja must reveal himself.",
    },
    reveal: {
      by: "RAJA",
      heading: "The Raja goes first",
      says: (
        <>
          Only the Raja shows his chit to everyone. The others keep theirs secret. <b>Reveal yourself</b> to begin the hunt.
        </>
      ),
      news: "Chits distributed! The Raja must reveal himself.",
      go: "Reveal the Raja",
    },
    guess: {
      by: "RAJA",
      heading: "Your turn: find the Rani",
      says: (
        <>
          One of these four is hiding the Rani. <b>Tap a glowing player</b> to name them. Their faces are only portraits, so they
          give no clue.
        </>
      ),
      news: "👑 You are the Raja! Now the Raja must find the Rani.",
      hint: "Tap a glowing player",
    },
    swap: {
      by: "CHOR",
      heading: "Hee hee, wrong guess!",
      says: (
        <>
          {W} had the Mantri. <b>A wrong guess swaps your chits.</b> Now {W} is the Raja and hunts on, and you hide with the Mantri,
          worth {points("MANTRI")}.
        </>
      ),
      news: `🔄 Wrong! ${W} is not the Rani. The chits are swapped.`,
    },
    found: {
      by: "RANI",
      heading: `${W} guesses right`,
      says: (
        <>
          {R} was hiding the Rani. <b>A right guess locks your points</b>, so {W} keeps the Raja’s {points("RAJA")}. The one who is
          found hunts next: {R}.
        </>
      ),
      news: `🎯 ${W} the Raja found the Rani: ${R}! +${worth("RAJA")} locked in.`,
    },
    hunted: {
      by: "MANTRI",
      heading: "Now they are looking for you",
      says: (
        <>
          The Rani must find the Mantri. <b>That is you</b>, but nobody knows it. Tap a line to fool them. It may be true or false!
        </>
      ),
      news: `${R} the Rani must find the Mantri.`,
    },
    hunt: {
      by: "MANTRI",
      heading: "You are found. Your turn!",
      says: (
        <>
          {R} named you, so now you hunt the next title. Two players are still hidden. <b>Tap the one you think is the Sipahi.</b>
        </>
      ),
      news: `🎯 ${R} the Rani found the Mantri: you! +${worth("RANI")} locked in.`,
      hint: "Tap a glowing player",
    },
    result: {
      by: "SIPAHI",
      heading: "You found me! Round over",
      says: (
        <>
          <b>Your {points("MANTRI")} points are safe.</b> Only the Chor was left, so the Chor is caught. Everyone scores the chit they
          hold at the end.
        </>
      ),
      news: "⛓️ The Chor is caught and the round is over!",
    },
    tools: {
      by: "SENAPATHI",
      heading: "In a real match",
      says: (
        <>
          You get <b>{Math.round(GAME_TIMINGS.turnMs / 1000)} seconds</b> for each turn, shown at the top. Beside it are the scores,
          the chat, and the <b>?</b> button that opens this lesson again.
        </>
      ),
      news: "⛓️ The Chor is caught and the round is over!",
    },
    finish: {
      by: "PRINCE",
      heading: "You are ready to play!",
      says: (
        <>
          Points add up over {DEFAULT_GAME_SETTINGS.roundsToPlay} rounds, or until someone reaches{" "}
          {DEFAULT_GAME_SETTINGS.targetScore.toLocaleString("en-IN")}. <b>The highest total wins.</b> With 6 players the Senapathi
          joins. With 7, so do I!
        </>
      ),
      news: "⛓️ The Chor is caught and the round is over!",
      go: doneLabel,
    },
  };

  const scene = scenes[beat];
  const phase = room.state === "SHUFFLING" ? "Kulukkal" : over ? "Results" : hunting ? "Royal Hunt" : "Royal Reveal";
  const chitShown = beat === "raja" || peek;

  return (
    <div className={`darbar darbar-game hall hall--practice ${darbarFontVars}`} data-beat={beat}>
      <CourtHall
        room={room}
        mode={mode}
        myUserId={ME}
        isMyTurnToGuess={myGuess && !climax}
        onAccuse={name}
        focusTable={beat === "bowl"}
        swap={swap}
        speech={climax ? undefined : speech}
      >
        {beat === "bowl" && (
          <KulukkalShuffle3D
            round={1}
            seed={20261}
            durationMs={BOWL_MS}
            remainingMs={BOWL_MS}
            seats={room.players}
            courtSize={COURT.length}
            mode={mode}
            myUserId={ME}
            onDone={afterBowl}
          />
        )}
      </CourtHall>

      {swap && <SwapNotice swap={swap} room={room} myUserId={ME} myRole={myRole} />}
      {beat === "result" && !climax && <RoundScroll room={room} myUserId={ME} />}

      <div className="hall-top">
        <button type="button" className="hall-panel practice-skip" onClick={onClose}>
          <X aria-hidden="true" /> {beat === "finish" ? "Close" : "Skip tutorial"}
        </button>
        <div className="hall-panel hall-banner">
          <h1>Practice round: {phase}</h1>
          <p>{scene.news}</p>
        </div>
        <div className="hall-panel hall-tools">
          {beat === "tools" && (
            <>
              <span className="hall-timer">{Math.round(GAME_TIMINGS.turnMs / 1000)}s</span>
              <i><Trophy aria-label="Scores" /></i>
              <i><MessageSquare aria-label="Chat" /></i>
              <i><CircleHelp aria-label="How to play" /></i>
            </>
          )}
          <button
            type="button"
            onClick={() => setMuted(sounds.toggleMute())}
            title={muted ? "Turn sound on" : "Mute sound"}
            aria-label={muted ? "Turn sound on" : "Mute sound"}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          {beat === "tools" && <i><LogOut aria-label="Leave room" /></i>}
        </div>
      </div>

      {chitShown && (
        <div className="hall-veil" onClick={() => setPeek(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <OrigamiChit3D
              chit={{ role: myRole, roleConfig: DEFAULT_ROLE_CONFIGS[myRole] }}
              isUnfolded
              onToggleUnfold={() => (peek ? setPeek(false) : next())}
            />
          </div>
        </div>
      )}

      <section ref={dockHeight} className="hall-panel coach" aria-labelledby="coach-title">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={scene.by} className="coach-face" src={art(scene.by)} alt={title(scene.by)} width={400} height={442} />
        <div className="coach-words">
          <h2 id="coach-title" ref={heading} tabIndex={-1}>
            {scene.heading}
          </h2>
          <p aria-live="polite">{scene.says}</p>
          {beat === "titles" && (
            <ul className="coach-cast">
              {COURT.map((role) => (
                <li key={role}>
                  <span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={art(role)} alt="" width={400} height={442} />
                  </span>
                  <b>{title(role)}</b>
                  <small>{points(role)}</small>
                </li>
              ))}
            </ul>
          )}
          {hunting && (
            <ol className="coach-chain" aria-label="The order of the hunt">
              {COURT.map((role, i) => (
                <li key={role} className={i < shown ? "is-found" : i === shown ? "is-target" : ""}>
                  {i < shown && <Check aria-label="Found:" />}
                  <span>{title(role)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        {beat === "hunted" && <QuickLines room={room} myUserId={ME} onSay={setSaid} />}
        {index >= at("chit") && (
          <button
            type="button"
            className={`hall-mychit ${beat === "chit" ? "is-called" : ""}`}
            onClick={openChit}
            disabled={chitShown}
            aria-label={beat === "chit" ? "Open your chit" : `Your chit: ${title(myRole)}`}
          >
            {beat === "chit" ? (
              <>
                <Crown aria-hidden="true" />
                <small>Your chit</small>
              </>
            ) : (
              <>
                <b>{title(myRole)}</b>
                <small>{points(myRole)} pts</small>
              </>
            )}
          </button>
        )}
        <footer>
          <button type="button" className="hall-btn" onClick={back} disabled={index === 0 || beat === "bowl"}>
            <ArrowLeft aria-hidden="true" /> Back
          </button>
          <span className="coach-count" aria-label={`Step ${index + 1} of ${BEATS.length}`}>
            {index + 1} / {BEATS.length}
          </span>
          {scene.hint ? (
            <strong className="coach-hint">{scene.hint}</strong>
          ) : (
            <button type="button" className="hall-btn hall-btn--gold" onClick={next}>
              {beat === "reveal" && <Crown aria-hidden="true" />}
              {scene.go ?? "Next"}
              {beat !== "reveal" && (beat === "finish" ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />)}
            </button>
          )}
        </footer>
      </section>

      <RoleClimaxOverlay3D
        climaxType={climax}
        avatar={
          climax === "CROWN_DESCEND"
            ? avatarOf({ avatar: user?.avatar, username: user?.username ?? "You" })
            : RIVALS.find((r) => r.id === chor)?.avatar
        }
        message={
          climax === "CROWN_DESCEND" ? "You are the Raja, and everyone knows it!" : `${nameOf(right)} found the Chor! ${nameOf(chor)} is under arrest!`
        }
        onClose={closeClimax}
      />
    </div>
  );
}
