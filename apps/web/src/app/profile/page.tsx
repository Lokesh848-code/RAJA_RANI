"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { AlertCircle, Check, CheckCircle2, Cookie, Copy, Crown, History, KeyRound, Shield, Swords, Trophy } from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import { DarbarShell, DarbarLoading } from "@/components/darbar/DarbarShell";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import { AvatarPicker } from "@/components/avatar/AvatarPicker";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { RoyalButton } from "@/components/darbar/RoyalButton";
import { CornerFlourish, TrumpetIcon, TurbanIcon } from "@/components/darbar/ornaments";
import { UsernameEditor } from "@/components/darbar/UsernameEditor";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";

export default function ProfilePage() {
  const { user, stats, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const sound = useDarbarSound();

  useEffect(() => {
    if (!authLoading && !user) router.push("/login");
  }, [authLoading, user, router]);
  const [copied, setCopied] = useState(false);
  const [matchHistory, setMatchHistory] = useState<any[]>([]);

  // Password change state
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [passErr, setPassErr] = useState("");

  useEffect(() => {
    if (user) {
      fetch("/api/matches/history")
        .then((r) => r.json())
        .then((data) => {
          if (data.success) setMatchHistory(data.history);
        })
        .catch(console.error);
    }
  }, [user?.id]);

  const copyCode = async () => {
    if (!user) return;
    await copyToClipboard(user.playerCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg("");
    setPassErr("");

    try {
      const res = await fetch("/api/players/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);

      setPassMsg("Password updated successfully!");
      setOldPassword("");
      setNewPassword("");
    } catch (err: any) {
      setPassErr(err.message || "Failed to update password");
    }
  };

  if (authLoading || !user) return <DarbarLoading />;

  const tablets = [
    { label: "Royal Rating", value: stats?.rating || 1200, Icon: Trophy },
    { label: "Wins", value: stats?.wins || 0, Icon: Crown },
    { label: "Matches Played", value: stats?.gamesPlayed || 0, Icon: Swords },
    { label: "Total Points", value: (stats?.totalPoints || 0).toLocaleString(), Icon: Shield },
  ];

  return (
    <DarbarShell user={user} onLogout={() => logout()} sound={sound}>
      <RoyalCrest title="Royal Chambers" ribbon="Your Title, Treasury & Seals" subline="Profile & Settings" />

      <div className="darbar-page">
        {/* Noble's portrait */}
        <section className="royal-card darbar-hero darbar-rise" style={{ ["--i" as string]: 1 }} aria-label="Your profile">
          <CornerFlourish className="royal-card-corner royal-card-corner--tl" />
          <CornerFlourish className="royal-card-corner royal-card-corner--tr" />
          <CornerFlourish className="royal-card-corner royal-card-corner--bl" />
          <CornerFlourish className="royal-card-corner royal-card-corner--br" />
          <PlayerAvatar avatar={user.avatar} username={user.username} className="darbar-hero-avatar" />
          <div className="darbar-hero-info">
            <UsernameEditor />
            <p className="darbar-muted">{user.email}</p>
            <button
              type="button"
              className="darbar-seal"
              onClick={copyCode}
              aria-label={`Player code ${user.playerCode}. Copy to clipboard`}
            >
              <span className="darbar-seal-label">Player Code</span>
              <span className="darbar-seal-code">{user.playerCode}</span>
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
            <span className="sr-only" aria-live="polite">
              {copied ? "Player code copied" : ""}
            </span>
          </div>
        </section>

        {/* Treasury tablets */}
        <ul className="darbar-tablets" aria-label="Your statistics">
          {tablets.map(({ label, value, Icon }, i) => (
            <li key={label} className="darbar-tablet darbar-rise" style={{ ["--i" as string]: 2 + i * 0.5 }}>
              <span className="royal-card-icon" aria-hidden="true">
                <Icon className="w-5 h-5" />
              </span>
              <span className="darbar-tablet-value">{value}</span>
              <span className="darbar-tablet-label">{label}</span>
            </li>
          ))}
        </ul>

        <div id="portrait">
          <RoyalCard
            index={3}
            icon={<TurbanIcon className="w-6 h-6" />}
            title="Your Portrait"
            subtitle="The face every court will see beside your name."
            headingId="portrait-heading"
          >
            <AvatarPicker />
          </RoyalCard>
        </div>

        <div className="darbar-page-grid darbar-page-grid--wide-left">
          {/* Match History */}
          <RoyalCard
            index={4}
            icon={<History className="w-6 h-6" />}
            title="Recent Battles"
            subtitle="Your latest courts and their spoils."
            headingId="battles-heading"
          >
            {matchHistory.length === 0 ? (
              <div className="darbar-courts-empty">
                <p>No recorded matches yet.</p>
                <p className="darbar-muted">Your battles will be chronicled here.</p>
              </div>
            ) : (
              <ul className="darbar-courts">
                {matchHistory.map((m, idx) => (
                  <li key={idx} className="darbar-court-row">
                    <div className="darbar-court-info">
                      <div className="darbar-court-name">
                        <span>Court</span>
                        <span className="darbar-court-code">{m.roomCode}</span>
                      </div>
                      <div className="darbar-court-slots">{new Date(m.playedAt).toLocaleDateString()}</div>
                    </div>
                    <div className="darbar-battle-score">
                      <span className="darbar-table-points">{m.myScore} Pts</span>
                      <span className="darbar-role-badge">{m.status}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </RoyalCard>

          <div className="darbar-page-col">
            {/* Change Password */}
            <RoyalCard
              index={5}
              icon={<KeyRound className="w-6 h-6" />}
              title="Security"
              subtitle="Change the key to your chambers."
              headingId="security-heading"
            >
              {passMsg && (
                <div className="darbar-alert darbar-alert--success darbar-alert--inline" role="status">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{passMsg}</span>
                </div>
              )}
              {passErr && (
                <div className="darbar-alert darbar-alert--inline" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{passErr}</span>
                </div>
              )}

              <form onSubmit={handlePasswordChange} className="darbar-form">
                <div>
                  <label htmlFor="old-password" className="darbar-label">
                    Current Password
                  </label>
                  <input
                    id="old-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="darbar-input darbar-input--text"
                  />
                </div>

                <div>
                  <label htmlFor="new-password" className="darbar-label">
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="darbar-input darbar-input--text"
                  />
                </div>

                <RoyalButton type="submit" variant="decree">
                  Update Password
                </RoyalButton>
              </form>
            </RoyalCard>

            {/* Court settings */}
            <RoyalCard
              index={6}
              icon={<TrumpetIcon className="w-6 h-6" muted={!sound.enabled} />}
              title="Court Settings"
              subtitle="How the palace greets you."
              headingId="settings-heading"
            >
              <label htmlFor="royal-chimes" className="darbar-check darbar-check--row">
                <input
                  id="royal-chimes"
                  type="checkbox"
                  checked={sound.enabled}
                  onChange={() => {
                    sound.toggle();
                  }}
                  className="sr-only"
                />
                <span className="darbar-check-box" aria-hidden="true" />
                <span>
                  Royal chimes
                  <span className="darbar-muted darbar-check-hint">Soft bells on hover and click in the Darbar.</span>
                </span>
              </label>
              <Link href="/cookies" className="darbar-profile-link" style={{ marginTop: 12 }}>
                <Cookie className="w-4 h-4" aria-hidden="true" /> Cookie choices
              </Link>
            </RoyalCard>
          </div>
        </div>
      </div>
    </DarbarShell>
  );
}
