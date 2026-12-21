"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { copyToClipboard } from "@/lib/clipboard";
import { AlertCircle, Check, CheckCircle2, Copy, Users } from "lucide-react";
import { DarbarShell, DarbarLoading } from "@/components/darbar/DarbarShell";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { RoyalButton } from "@/components/darbar/RoyalButton";
import { MandalaRing } from "@/components/darbar/ornaments";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";

export default function TeamsPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const sound = useDarbarSound();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [myTeams, setMyTeams] = useState<any[]>([]);
  const [publicTeams, setPublicTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchTeams = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/teams");
      const data = await res.json();
      if (data.success) {
        setMyTeams(data.myTeams);
        setPublicTeams(data.publicTeams);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchTeams();
  }, [user?.id]);

  useEffect(() => {
    if (!authLoading && !user) router.push("/login");
  }, [authLoading, user, router]);

  const copyInvite = async (code: string) => {
    if (await copyToClipboard(code)) {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: teamName, description: teamDesc }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);

      setSuccess(`Team ${data.team.name} created! Invite code: ${data.team.inviteCode}`);
      setTeamName("");
      setTeamDesc("");
      fetchTeams();
    } catch (err: any) {
      setError(err.message || "Failed to create team");
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/teams/join-by-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: inviteCode.trim().toUpperCase() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);

      setSuccess(data.message);
      setInviteCode("");
      fetchTeams();
    } catch (err: any) {
      setError(err.message || "Failed to join team");
    }
  };

  if (authLoading || !user) return <DarbarLoading />;

  const InviteSeal = ({ code }: { code: string }) => (
    <button
      type="button"
      className="darbar-seal darbar-seal--small"
      onClick={() => copyInvite(code)}
      aria-label={`Copy invite code ${code}`}
      title="Copy invite code"
    >
      <span className="darbar-seal-code">{code}</span>
      {copiedCode === code ? <Check className="w-3 h-3" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
    </button>
  );

  return (
    <DarbarShell user={user} onLogout={() => logout()} sound={sound}>
      <RoyalCrest
        compact
        title="Royal Guilds"
        ribbon="Forge Alliances Across the Kingdom"
        subline="Guilds & Teams"
      />

      <div className="darbar-page">
        {error && (
          <div className="darbar-alert" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="darbar-alert darbar-alert--success" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {copiedCode ? "Invite code copied" : ""}
        </span>

        <div className="darbar-page-grid">
          <div className="darbar-page-col">
            {/* Create Team */}
            <RoyalCard
              index={1}
              emblem="/images/darbar/emblem-palace.png"
              title="Establish Guild"
              subtitle="Raise your banner and gather companions."
              headingId="create-guild-heading"
              onHover={() => sound.chime()}
            >
              <form onSubmit={handleCreateTeam} className="darbar-form">
                <div>
                  <label htmlFor="team-name" className="darbar-label">
                    Team / Guild Name
                  </label>
                  <input
                    id="team-name"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Pallava Royal Guard"
                    className="darbar-input darbar-input--text"
                  />
                </div>

                <div>
                  <label htmlFor="team-desc" className="darbar-label">
                    Motto or Description
                  </label>
                  <textarea
                    id="team-desc"
                    rows={2}
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                    placeholder="Our realm fears no thief..."
                    className="darbar-input darbar-input--text darbar-textarea"
                  />
                </div>

                <RoyalButton type="submit" variant="decree" onClick={() => sound.chime(true)}>
                  Create Guild
                </RoyalButton>
              </form>
            </RoyalCard>

            {/* Join by Code */}
            <RoyalCard
              index={2}
              emblem="/images/darbar/emblem-gate.png"
              title="Join by Invitation"
              subtitle="Enter the seal a guild has sent you."
              headingId="join-guild-heading"
              onHover={() => sound.chime()}
            >
              <form onSubmit={handleJoinByCode} className="darbar-form">
                <div>
                  <label htmlFor="invite-code" className="darbar-label">
                    Invite Code
                  </label>
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. TMROYAL"
                    autoComplete="off"
                    spellCheck={false}
                    className="darbar-input"
                  />
                </div>

                <RoyalButton type="submit" variant="decree" disabled={!inviteCode.trim()} onClick={() => sound.chime(true)}>
                  Join Team
                </RoyalButton>
              </form>
            </RoyalCard>
          </div>

          <div className="darbar-page-col">
            {/* My Teams */}
            <RoyalCard
              index={3}
              emblem="/images/darbar/emblem-crown.png"
              title="My Memberships"
              subtitle="The guilds that fly your colours."
              headingId="my-teams-heading"
              onHover={() => sound.chime()}
            >
              {loading ? (
                <div className="darbar-courts-empty">
                  <MandalaRing className="darbar-queue-ring" />
                  <span className="darbar-shimmer-text">Consulting the guild rolls…</span>
                </div>
              ) : myTeams.length === 0 ? (
                <div className="darbar-courts-empty">
                  <p>You have not joined any teams yet.</p>
                  <p className="darbar-muted">Create one or join using an invite code.</p>
                </div>
              ) : (
                <ul className="darbar-courts">
                  {myTeams.map((team) => (
                    <li key={team.id} className="darbar-court-row">
                      <div className="darbar-court-info">
                        <div className="darbar-court-name">
                          <span>{team.name}</span>
                          <span className="darbar-role-badge">{team.myRole}</span>
                        </div>
                        <p className="darbar-row-motto">{team.description || "No motto"}</p>
                        <div className="darbar-court-slots">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{team.memberCount} members</span>
                        </div>
                      </div>
                      <InviteSeal code={team.inviteCode} />
                    </li>
                  ))}
                </ul>
              )}
            </RoyalCard>

            {/* Public Teams Directory */}
            <RoyalCard
              index={4}
              emblem="/images/darbar/emblem-swords.png"
              title="Guild Directory"
              subtitle="Public guilds recruiting across the kingdom."
              headingId="directory-heading"
              onHover={() => sound.chime()}
            >
              {loading ? (
                <div className="darbar-courts-empty">
                  <MandalaRing className="darbar-queue-ring" />
                  <span className="darbar-shimmer-text">Consulting the guild rolls…</span>
                </div>
              ) : publicTeams.length === 0 ? (
                <div className="darbar-courts-empty">
                  <p>No public guilds yet.</p>
                  <p className="darbar-muted">Be the first to raise a banner.</p>
                </div>
              ) : (
                <ul className="darbar-courts">
                  {publicTeams.map((team) => (
                    <li key={team.id} className="darbar-court-row">
                      <div className="darbar-court-info">
                        <div className="darbar-court-name">
                          <span>{team.name}</span>
                        </div>
                        {team.description && <p className="darbar-row-motto">{team.description}</p>}
                        <div className="darbar-court-slots">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Leader: {team.owner.username} · {team.memberCount} members
                          </span>
                        </div>
                      </div>
                      <InviteSeal code={team.inviteCode} />
                    </li>
                  ))}
                </ul>
              )}
            </RoyalCard>
          </div>
        </div>
      </div>
    </DarbarShell>
  );
}
