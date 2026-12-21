import { AVATAR_SETS, avatarName, isAvatarId } from "@raja-rani/shared";
import "./avatar.css";

const file = (id: string) => `/images/avatars/${id.replace("_", "-")}`;
/** The portrait in its carved gold frame, on a transparent background. */
export const framedAvatar = (id: string) => `${file(id)}.webp`;

/** The whole character sitting cross-legged, for the sofas of the throne hall. */
export const seatedAvatar = (id: string) => `/images/seated/${id.replace("_", "-")}.webp`;

const EVERY_FACE = AVATAR_SETS.flatMap((set) => set.faces.map((face) => face.id));

/**
 * The character a player appears as: the one they chose, or one lent to them by
 * name until they choose, so that nobody at the table is faceless.
 */
export function avatarOf({ avatar, username }: { avatar?: string | null; username: string }): string {
  if (isAvatarId(avatar)) return avatar;
  let hash = 7;
  for (const ch of username) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return EVERY_FACE[hash % EVERY_FACE.length];
}

/** A player's face, filling whatever medallion `className` draws. */
export function PlayerAvatar({
  avatar,
  username,
  className = "",
}: {
  avatar?: string | null;
  username: string;
  className?: string;
}) {
  const id = avatarOf({ avatar, username });
  return (
    <span className={`player-avatar ${className}`} aria-hidden="true" title={avatarName(id)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${file(id)}-face.webp`} alt="" draggable={false} />
    </span>
  );
}
