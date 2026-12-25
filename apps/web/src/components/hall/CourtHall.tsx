"use client";

import { useEffect, useState, type ReactNode } from "react";
import { DEFAULT_ROLE_CONFIGS, type PublicPlayerInfo, type RoomStateView } from "@raja-rani/shared";
import { Crown, Plus, X } from "lucide-react";
import { BotCrest, BotFace } from "@/components/bots/BotCrest";
import { PlayerAvatar, avatarOf, seatedAvatar } from "@/components/avatar/PlayerAvatar";
import type { ChitSwap } from "./SwapNotice";
import { HALL, SPRITE_RATIO, seatPlayers, shortRole, type HallMode, type SeatedPlayer } from "./seating";

const TALL_QUERY = "(max-aspect-ratio: 5/4)";

export function useHallMode(): HallMode {
  const [mode, setMode] = useState<HallMode>(() =>
    typeof window !== "undefined" && window.matchMedia(TALL_QUERY).matches ? "tall" : "wide"
  );
  useEffect(() => {
    const q = window.matchMedia(TALL_QUERY);
    const update = () => setMode(q.matches ? "tall" : "wide");
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return mode;
}

interface CourtHallProps {
  room: RoomStateView;
  mode: HallMode;
  myUserId?: string;
  isMyTurnToGuess: boolean;
  onAccuse: (suspectId: string) => void;
  /** Host only: seat a bot at this empty place. */
  onSeatBot?: (place: number) => void;
  /** Host only: send a bot away before the match. */
  onRemoveBot?: (botId: string) => void;
  /** Host only: let a bot play for someone who dropped. */
  onStandIn?: (userId: string) => void;
  /** Leans in towards the table while the kulukkal runs. */
  focusTable?: boolean;
  /** Two players who have just traded chits after a wrong guess. */
  swap?: ChitSwap | null;
  /** What each player has just said, by user id. */
  speech?: Record<string, string>;
  /** Drawn on the table top, behind the players seated nearest to us. */
  children?: ReactNode;
}

/** The painted throne hall with every member of the court sitting on their sofa. */
export function CourtHall(props: CourtHallProps) {
  const { room, mode, myUserId, focusTable, swap, children } = props;
  const art = HALL[mode];
  // Show the hall only once its layers are in, so nobody floats in the dark
  const [readyArt, setReadyArt] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.allSettled(
      [art.hall, art.table, art.front].map((src) => {
        const layer = new Image();
        layer.src = src;
        return layer.decode();
      })
    ).then(() => live && setReadyArt(art.hall));
    return () => {
      live = false;
    };
  }, [art]);
  const seated = seatPlayers(room.players, room.maxPlayers, myUserId);
  const at = (seats: number[]) => seated.filter((s) => seats.includes(s.seat));
  const figures = (seats: number[]) => at(seats).map((s) => <Sitter key={s.seat} {...props} {...s} />);
  const rosetteOf = (userId: string) => {
    const seat = seated.find((s) => s.player?.userId === userId)?.seat;
    if (seat === undefined) return null;
    const { x, y } = art.seats[seat].rosette;
    return { x: `${(x / art.w) * 100}%`, y: `${(y / art.h) * 100}%` };
  };
  const swapEnds = swap ? [rosetteOf(swap.guesserId), rosetteOf(swap.suspectId)] : [];
  const spoken = mode === "tall" ? Object.fromEntries(Object.entries(props.speech ?? {}).slice(-1)) : props.speech;
  const chitsOut = room.state === "CHIT_PICKING" || room.state === "GUESSING_PHASE" || room.state === "ROUND_RESULTS";

  return (
    <div className={`hall-stage hall-stage--${mode} ${focusTable ? "is-focused" : ""} ${readyArt === art.hall ? "is-ready" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={art.hall} className="hall-layer" src={art.hall} alt="" draggable={false} />
      <div aria-hidden="true">
        {art.lamps.map(([x, y, r], i) => (
          <i
            key={i}
            className="hall-lamp"
            style={{
              left: `${(x / art.w) * 100}%`,
              top: `${(y / art.h) * 100}%`,
              width: `${((r * 2) / art.w) * 100}%`,
              animationDelay: `${i * -0.83}s`,
              animationDuration: `${2.6 + (i % 3) * 0.7}s`,
            }}
          />
        ))}
      </div>
      {figures([4, 5])}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={art.table} className="hall-layer" src={art.table} alt="" draggable={false} />
      {figures([3, 6])}
      {chitsOut &&
        !focusTable &&
        seated.map(({ seat, player }) =>
          player ? (
            <span
              key={player.userId}
              aria-hidden="true"
              className={`hall-chit ${player.revealedRole ? "is-open" : ""} ${
                swap && (swap.guesserId === player.userId || swap.suspectId === player.userId) ? "is-swapping" : ""
              }`}
              style={{
                left: `${(art.seats[seat].rosette.x / art.w) * 100}%`,
                top: `${(art.seats[seat].rosette.y / art.h) * 100}%`,
              }}
            >
              <i />
            </span>
          ) : null
        )}
      {swap &&
        swapEnds[0] &&
        swapEnds[1] &&
        [swapEnds, [...swapEnds].reverse()].map(([from, to], i) => (
          <span
            key={`${swap.key}:${i}`}
            aria-hidden="true"
            className="hall-chit hall-chit--flying"
            style={{ "--fx": from!.x, "--fy": from!.y, "--tx": to!.x, "--ty": to!.y } as React.CSSProperties}
          >
            <i />
          </span>
        ))}
      {children}
      {figures([7, 2])}
      {figures([1])}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={art.front} className="hall-layer" src={art.front} alt="" draggable={false} />
      <div className="hall-glow" aria-hidden="true" />
      {/* Name plates come last so nothing covers a name */}
      {seated.map((s) => (
        <Plate key={s.seat} {...props} {...s} speech={spoken} />
      ))}
    </div>
  );
}

function seatStatus({ room, myUserId, isMyTurnToGuess }: CourtHallProps, p: PublicPlayerInfo) {
  const isSelf = p.userId === myUserId;
  const isGuesser = p.userId === room.currentGuesserId;
  const isConfirmed = (room.confirmedRoleUsers ?? []).includes(p.userId) || (!!p.revealedRole && !isGuesser);
  return {
    isSelf,
    isGuesser,
    isConfirmed,
    canGuess: isMyTurnToGuess && !isSelf && !isConfirmed,
    isCleared: !isConfirmed && (room.clearedUserIds ?? []).includes(p.userId),
  };
}

/** The player's chosen character, sitting on their sofa. Never hints at their hidden role. */
function Sitter({ seat, player, mode, ...rest }: CourtHallProps & SeatedPlayer) {
  if (!player) return null;
  const art = HALL[mode];
  const spot = art.seats[seat];
  const { isGuesser, canGuess } = seatStatus({ mode, ...rest }, player);
  const { swap, speech } = rest;
  const swapping = !!swap && (swap.guesserId === player.userId || swap.suspectId === player.userId);
  const away = !player.isBot && !player.isConnected && rest.room.state !== "LOBBY";
  return (
    <div
      className={`hall-sitter ${isGuesser ? "is-turn" : ""} ${canGuess ? "is-suspect" : ""} ${swapping ? "is-swapping" : ""} ${
        speech?.[player.userId] ? "is-talking" : ""
      } ${away ? "is-away" : ""}`}
      onClick={canGuess ? () => rest.onAccuse(player.userId) : undefined}
      style={{
        left: `${((spot.x - spot.size / 2) / art.w) * 100}%`,
        top: `${((spot.y - spot.size * SPRITE_RATIO) / art.h) * 100}%`,
        width: `${(spot.size / art.w) * 100}%`,
      }}
    >
      {/* Remounted on every swap so the jump always plays from the start */}
      <div className="hall-sitter-move" key={swapping ? swap.key : "still"}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="hall-sitter-body"
          src={seatedAvatar(avatarOf(player))}
          alt=""
          width={600}
          height={720}
          draggable={false}
          style={{ animationDelay: `${seat * -0.9}s` }}
        />
      </div>
    </div>
  );
}

function Plate(props: CourtHallProps & SeatedPlayer) {
  const { room, seat, place, player, mode, swap, speech, onAccuse, onSeatBot, onRemoveBot, onStandIn } = props;
  const art = HALL[mode];
  const { plate } = art.seats[seat];
  const style = {
    "--x": plate.x / art.w,
    "--y": plate.y / art.h,
  } as React.CSSProperties;
  const base = `hall-plate hall-plate--${seat} ${plate.above ? "hall-plate--above" : ""}`;

  if (!player) {
    return onSeatBot ? (
      <button type="button" className={`${base} is-empty`} style={style} onClick={() => onSeatBot(place)} aria-label="Seat an AI bot here">
        <Plus aria-hidden="true" />
        <span className="hall-plate-text">
          <b>Empty seat</b>
          <small>Seat a bot</small>
        </span>
      </button>
    ) : (
      <div className={`${base} is-empty`} style={style}>
        <span className="hall-plate-text">
          <b>Empty seat</b>
          <small>Awaiting a guest</small>
        </span>
      </div>
    );
  }

  const { isSelf, isGuesser, isConfirmed, canGuess, isCleared } = seatStatus(props, player);
  const targetName = room.currentTargetRole ? shortRole(DEFAULT_ROLE_CONFIGS[room.currentTargetRole].name) : "suspect";
  const inLobby = room.state === "LOBBY";
  const away = !player.isBot && !player.isConnected && !inLobby;

  const status = canGuess
    ? `Name as ${targetName}`
    : player.revealedRole
      ? shortRole(DEFAULT_ROLE_CONFIGS[player.revealedRole].name)
      : isCleared
        ? `Not the ${targetName}`
        : isConfirmed
          ? "Confirmed"
          : inLobby
            ? room.gathering
              ? player.isConnected
                ? "Here"
                : "On the way"
              : player.isHost
                ? "Host"
                : player.isBot || player.isReady
                  ? "Ready"
                  : "Not ready"
            : `${player.score} pts`;

  const justSwapped = !!swap && (swap.guesserId === player.userId || swap.suspectId === player.userId);

  const body = (
    <>
      {speech?.[player.userId] && <span className="hall-speech">{speech[player.userId]}</span>}
      {justSwapped && !isGuesser && <span className="hall-plate-tag">Swapped</span>}
      {isGuesser && (
        <span className="hall-plate-tag">{room.state === "CHIT_PICKING" ? "Revealing" : "Hunting"}</span>
      )}
      {player.isBot ? (
        <BotFace player={player} className="hall-plate-face" />
      ) : (
        <PlayerAvatar avatar={player.avatar} username={player.username} className="hall-plate-face" />
      )}
      <span className="hall-plate-text">
        <b title={player.username}>
          {player.revealedRole === "RAJA" && <Crown className="hall-plate-crown" aria-hidden="true" />}
          <span>{player.username}</span>
          {isSelf && <em>You</em>}
        </b>
        <span className="hall-plate-line">
          <small>{away ? "Away" : status}</small>
          {player.isBot && !canGuess && !isCleared && (
            <span className="hall-plate-bot">
              <BotCrest difficulty={player.botDifficulty} standIn={player.isStandIn} />
            </span>
          )}
        </span>
      </span>
    </>
  );
  const cls = `${base} ${isSelf ? "is-self" : ""} ${isGuesser ? "is-turn" : ""} ${canGuess ? "is-suspect" : ""} ${away ? "is-away" : ""} ${justSwapped ? "is-swapped" : ""}`;

  if (canGuess) {
    return (
      <button
        type="button"
        className={cls}
        style={style}
        onClick={() => onAccuse(player.userId)}
        aria-label={`Name ${player.username} as the ${targetName}`}
      >
        {body}
      </button>
    );
  }
  return (
    <div className={cls} style={style}>
      {body}
      {player.isBot && onRemoveBot && (
        <button
          type="button"
          className="hall-plate-remove"
          onClick={() => onRemoveBot(player.userId)}
          title="Remove this bot"
          aria-label={`Remove ${player.username}`}
        >
          <X aria-hidden="true" />
        </button>
      )}
      {away && onStandIn && (
        <button
          type="button"
          className="hall-plate-standin"
          onClick={() => onStandIn(player.userId)}
          title="Let a bot play this seat until they return"
        >
          Bot stand-in
        </button>
      )}
    </div>
  );
}
