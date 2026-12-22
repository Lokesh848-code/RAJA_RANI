"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CourtGatePage, GateField, GateLinks, GatePanel } from "@/components/landing/CourtGate";
import { RoyalEnterButton } from "@/components/landing/RoyalEnterButton";
import { callServer } from "@/lib/api";

/** Ask for a reset link, or (arriving from that link with ?token=) choose a new password. */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "sent" | "reset" | "done">("request");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Take the token out of the address bar so it is not left in the history
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get("token");
    if (!fromLink) return;
    setToken(fromLink);
    setStep("reset");
    window.history.replaceState(null, "", "/forgot-password");
  }, []);

  const post = async (url: string, body: object) => {
    setError("");
    setBusy(true);
    try {
      const res = await callServer(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Something went wrong. Please try again.");
      return data;
    } catch (err: any) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await post("/api/auth/forgot-password", { email });
    if (!data) return;
    if (data.devToken) {
      // Only on a developer's own machine, where no email is sent
      setToken(data.devToken);
      setStep("reset");
    } else {
      setStep("sent");
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await post("/api/auth/reset-password", { token, newPassword }))) return;
    setStep("done");
    window.setTimeout(() => router.push("/login"), 2200);
  };

  const subtitle = {
    request: "Enter your email and we will send you a way back in",
    sent: "Look for a letter from the court",
    reset: "Choose a new password for your title",
    done: "Your title is restored",
  }[step];
  const notice = {
    request: "",
    sent: `If ${email} belongs to a member of the court, a reset link is on its way. It works for one hour.`,
    reset: "",
    done: "Your password is changed. Taking you to sign in…",
  }[step];

  return (
    <CourtGatePage>
      <GatePanel title="Recover Access" subtitle={subtitle} error={error} notice={notice} close="/login">
        {step === "request" && (
          <form onSubmit={handleRequest} className="rr-gate-form">
            <GateField
              id="recover-email"
              label="Email Address"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            <RoyalEnterButton type="submit" block label={busy ? "Sending..." : "Send Reset Link"} disabled={busy} />
          </form>
        )}
        {step === "reset" && (
          <form onSubmit={handleReset} className="rr-gate-form">
            <GateField
              id="recover-password"
              label="New Password"
              type="password"
              required
              autoFocus
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              hint="You will be signed out everywhere else."
            />
            <RoyalEnterButton type="submit" block label={busy ? "Saving..." : "Save Password"} disabled={busy} />
          </form>
        )}
        <p className="rr-gate-note">Remembered it?</p>
        <GateLinks
          links={[
            { href: "/login", label: "Sign In" },
            { href: "/register", label: "Create an Account" },
          ]}
        />
      </GatePanel>
    </CourtGatePage>
  );
}
