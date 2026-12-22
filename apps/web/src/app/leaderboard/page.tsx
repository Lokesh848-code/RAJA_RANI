"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { callServer } from "@/lib/api";
import { Crown, Trophy } from "lucide-react";
import { DarbarShell } from "@/components/darbar/DarbarShell";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { MandalaRing } from "@/components/darbar/ornaments";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";

const PODIUM_ORDER = [1, 0, 2]; // silver, gold, bronze, left to right
const PODIUM_TITLES = ["Samrat", "Maharaja", "Raja"];

export default function LeaderboardPage() {
  const { user, logout } = useAuth();
  const sound = useDarbarSound();
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // "ranked" is the human-only board; "practice" lists matches played with AI bots
  const [board, setBoard] = useState<"ranked" | "practice">("ranked");
  const practice = board === "practice";

  useEffect(() => {
    async function fetchLeaderboard() {
      setLoading(true);
      try {
        const res = await callServer(practice ? "/api/leaderboard?board=practice" : "/api/leaderboard");
        const data = await res.json();
        if (data.success) {
          setLeaderboard(data.leaderboard);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchLeaderboard();
  }, [practice]);

  const top = leaderboard.slice(0, 3);

  return (
    <DarbarShell user={user} onLogout={() => logout()} sound={sound}>
      <RoyalCrest
        title="Hall of Royals"
        ribbon="The Kingdom's Finest Lords & Ladies"
        subline={practice ? "Practice courts against AI bots" : "Ranked by royal rating"}
      />

      <div className="darbar-page">
        <div className="darbar-seals darbar-board-toggle" role="radiogroup" aria-label="Which board">
          {(["ranked", "practice"] as const).map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={board === b}
              className={`darbar-btn darbar-btn--seal ${board === b ? "is-active" : ""}`}
              onClick={() => setBoard(b)}
            >
              {b === "ranked" ? "Ranked Hall" : "Practice vs AI"}
            </button>
          ))}
        </div>

        {/* Podium of the top three */}
        {!loading && top.length > 0 && (
          <ol className="darbar-podium darbar-rise" style={{ ["--i" as string]: 1 }} aria-label="Top three royals">
            {PODIUM_ORDER.filter((i) => top[i]).map((i) => {
              const p = top[i];
              return (
                <li key={p.userId} className={`darbar-podium-step darbar-podium-step--${i + 1}`}>
                  {i === 0 && <Crown className="darbar-podium-crown" aria-hidden="true" />}
                  <PlayerAvatar avatar={p.avatar} username={p.username} className="darbar-podium-avatar" />
                  <p className="darbar-podium-name">{p.username}</p>
                  <p className="darbar-podium-title">{PODIUM_TITLES[i]}</p>
                  <p className="darbar-podium-rating">
                    {practice ? p.wins : p.rating}
                    <span>{practice ? " wins" : " rating"}</span>
                  </p>
                  <div className="darbar-podium-base">
                    <span className="darbar-podium-rank">#{p.rank}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <RoyalCard
          index={2}
          icon={<Trophy className="w-6 h-6" />}
          title="The Royal Ledger"
          subtitle="Every noble of the realm, by tactical deception and rating."
          headingId="ledger-heading"
        >
          {loading ? (
            <div className="darbar-courts-empty">
              <MandalaRing className="darbar-queue-ring" />
              <span className="darbar-shimmer-text">Unrolling the royal ledger…</span>
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="darbar-courts-empty">
              <p>{practice ? "No practice courts recorded yet." : "No royals have been ranked yet."}</p>
              <p className="darbar-muted">
                {practice ? "Summon a court of AI bots from the lobby." : "Play a match to earn your place in the hall."}
              </p>
            </div>
          ) : (
            <div className="darbar-table-wrap">
              <table className="darbar-table">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Lord / Lady</th>
                    <th scope="col">Player Code</th>
                    {!practice && <th scope="col" className="is-num">Rating</th>}
                    <th scope="col" className="is-num">Wins</th>
                    <th scope="col" className="is-num">Matches</th>
                    <th scope="col" className="is-num">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((player) => (
                    <tr key={player.userId} className={player.userId === user?.id ? "is-me" : ""}>
                      <td>
                        <span className={`darbar-rank-seal darbar-rank-seal--${Math.min(player.rank, 4)}`}>
                          {player.rank === 1 && <Crown className="w-3 h-3" aria-hidden="true" />}
                          {player.rank}
                        </span>
                      </td>
                      <td>
                        <span className="darbar-table-name">
                          <PlayerAvatar avatar={player.avatar} username={player.username} className="darbar-table-avatar" />
                          {player.username}
                          {player.userId === user?.id && <span className="darbar-you">You</span>}
                        </span>
                      </td>
                      <td className="darbar-table-code">{player.playerCode}</td>
                      {!practice && <td className="is-num darbar-table-rating">{player.rating}</td>}
                      <td className="is-num">{player.wins}</td>
                      <td className="is-num darbar-muted">{player.gamesPlayed}</td>
                      <td className="is-num darbar-table-points">{player.totalPoints.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </RoyalCard>
      </div>
    </DarbarShell>
  );
}
