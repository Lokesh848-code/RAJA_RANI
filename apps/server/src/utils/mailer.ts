/**
 * Password reset email, sent through Resend's HTTP API (https://resend.com).
 * Needs RESEND_API_KEY and MAIL_FROM, e.g. "Raja Rani <court@yourdomain.com>".
 */
export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

export async function sendPasswordReset(to: string, username: string, token: string) {
  const site = (process.env.CLIENT_URL || "http://localhost:3000").split(",")[0].trim().replace(/\/$/, "");
  const link = `${site}/forgot-password?token=${token}`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject: "Reset your Raja Rani password",
      text: `Hello ${username},\n\nUse this link within one hour to choose a new password:\n${link}\n\nIf you did not ask for this, ignore this email. Your password stays the same.\n\nRaja Rani Online`,
    }),
  });
  if (!res.ok) throw new Error(`Email service answered ${res.status}`);
}
