"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { callServer } from "@/lib/api";
import { CourtGatePage, GateField, GateLinks, GatePanel } from "@/components/landing/CourtGate";
import { RoyalEnterButton } from "@/components/landing/RoyalEnterButton";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user, loading, login } = useAuth();
  const router = useRouter();

  // Already signed in: go straight to the lobby.
  useEffect(() => {
    if (!loading && user) router.replace("/lobby");
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The two passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      const res = await callServer("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Registration failed");
      login(data.user);
      router.push("/lobby");
    } catch (err: any) {
      setError(err.message || "Failed to create account");
      setSubmitting(false);
    }
  };

  return (
    <CourtGatePage>
      <GatePanel title="Claim Your Title" subtitle="Join the court and receive your own player code" error={error} close="/">
        <form onSubmit={handleSubmit} className="rr-gate-form rr-gate-form--pairs">
          <GateField
            id="claim-name"
            label="Court Name"
            required
            autoFocus
            autoComplete="username"
            minLength={3}
            maxLength={20}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your name at court"
          />
          <GateField
            id="claim-email"
            label="Email Address"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <GateField
            id="claim-password"
            label="Password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6"
          />
          <GateField
            id="claim-confirm"
            label="Confirm"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Once more"
          />
          <RoyalEnterButton type="submit" block label={submitting ? "Sealing..." : "Join the Realm"} disabled={submitting} />
        </form>
        <p className="rr-gate-note">Already hold a title?</p>
        <GateLinks
          links={[
            { href: "/login", label: "Sign In" },
            { href: "/how-to-play", label: "How to Play" },
          ]}
        />
      </GatePanel>
    </CourtGatePage>
  );
}
