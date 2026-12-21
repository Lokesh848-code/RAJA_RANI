import crypto from "crypto";
import type { CookieOptions, Response } from "express";
import { prisma } from "../db";
import { generateSessionToken } from "./crypto";

export const SESSION_COOKIE = "session_token";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/** HttpOnly: scripts cannot read it. SameSite=Lax: other sites cannot use it. */
const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
});

const setSessionCookie = (res: Response, token: string) =>
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MS });

export const clearSessionCookie = (res: Response) => res.clearCookie(SESSION_COOKIE, cookieOptions());

/** Opens a new session for the player and hands it to the browser as a cookie. */
export async function startSession(res: Response, userId: string) {
  const token = generateSessionToken();
  await prisma.session.create({ data: { userId, token, expiresAt: new Date(Date.now() + SESSION_MS) } });
  setSessionCookie(res, token);
}

/** Players who keep visiting stay signed in: past the halfway point the session starts over. */
export async function renewSession(res: Response, session: { id: string; token: string; expiresAt: Date }) {
  if (session.expiresAt.getTime() - Date.now() > SESSION_MS / 2) return;
  await prisma.session.updateMany({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + SESSION_MS) } });
  setSessionCookie(res, session.token);
}

// ---------------------------------------------------------------------------
// Socket tickets. The realtime server can sit on another domain, where the
// session cookie is not sent, so a signed-in page swaps its cookie for a ticket
// that opens one connection within a minute.
// ---------------------------------------------------------------------------
const TICKET_MS = 60_000;
const tickets = new Map<string, { userId: string; expires: number }>();

export function issueSocketTicket(userId: string): string {
  const now = Date.now();
  for (const [key, t] of tickets) if (t.expires < now) tickets.delete(key);
  const ticket = crypto.randomBytes(32).toString("hex");
  tickets.set(ticket, { userId, expires: now + TICKET_MS });
  return ticket;
}

/** The player a ticket belongs to, or null. A ticket works once. */
export function redeemSocketTicket(ticket: unknown): string | null {
  if (typeof ticket !== "string") return null;
  const found = tickets.get(ticket);
  tickets.delete(ticket);
  return found && found.expires >= Date.now() ? found.userId : null;
}
