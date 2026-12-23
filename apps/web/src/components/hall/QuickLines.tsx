"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { DEFAULT_ROLE_CONFIGS, type RoomStateView } from "@raja-rani/shared";
import { X } from "lucide-react";
import { shortRole } from "./seating";

/** Long enough to read a line before the next one replaces it. */
const REST_MS = 2500;

interface QuickLinesProps {
  room: RoomStateView;
  myUserId?: string;
  onSay: (line: string) => void;
}

/**
 * Ready lines for the hunt, true or false as the player likes. What is offered depends
 * only on what the whole court can see, never on the player's chit, so the choice of
 * lines gives nothing away. Bots read the "I am not…" lines as they read typed ones.
 */
export function QuickLines({ room, myUserId, onSay }: QuickLinesProps) {
  const [blaming, setBlaming] = useState(false);
  const [resting, setResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  // A new hunt has a new title, and maybe other suspects
  useEffect(() => setBlaming(false), [room.currentTargetRole, room.currentGuesserId]);

  if (room.state !== "GUESSING_PHASE" || !room.currentTargetRole) return null;

  const title = shortRole(DEFAULT_ROLE_CONFIGS[room.currentTargetRole].name);
  const found = room.confirmedRoleUsers ?? [];
  const isHunter = room.currentGuesserId === myUserId;
  const cleared = room.clearedUserIds ?? [];
  /** The hunted title could still be theirs, as far as the court can tell. */
  const isSuspect = !isHunter && !!myUserId && !found.includes(myUserId) && !cleared.includes(myUserId);
  const suspects = room.players.filter(
    (p) =>
      p.userId !== myUserId &&
      p.userId !== room.currentGuesserId &&
      !found.includes(p.userId) &&
      !cleared.includes(p.userId)
  );

  const lines = isHunter
    ? [`Who is the ${title}?`, "Somebody is lying…", "I know who it is!"]
    : isSuspect
      ? [`I am not the ${title}!`, `I am the ${title}. Pick me!`, "You will never guess!"]
      : ["Choose carefully!", "I know who it is!", "Well played!"];

  const say = (line: string) => {
    onSay(line);
    setBlaming(false);
    setResting(true);
    timer.current = setTimeout(() => setResting(false), REST_MS);
  };

  return (
    <div className="hall-lines" role="group" aria-label={blaming ? `Who do you say is the ${title}?` : "Say something to the court"}>
      {blaming ? (
        <>
          <button type="button" className="hall-lines-back" onClick={() => setBlaming(false)} aria-label="Back to the other lines">
            <X aria-hidden="true" />
          </button>
          {suspects.map((p) => (
            <button key={p.userId} type="button" disabled={resting} onClick={() => say(`${p.username} is the ${title}!`)}>
              {p.username}
            </button>
          ))}
        </>
      ) : (
        <>
          {lines.map((line, i) => (
            <Fragment key={line}>
              <button type="button" disabled={resting} onClick={() => say(line)}>
                {line}
              </button>
              {/* Second, so phones show it without sliding. The hunter names people by tapping them. */}
              {i === 0 && !isHunter && suspects.length > 0 && (
                <button type="button" disabled={resting} onClick={() => setBlaming(true)}>
                  Blame someone…
                </button>
              )}
            </Fragment>
          ))}
        </>
      )}
    </div>
  );
}
