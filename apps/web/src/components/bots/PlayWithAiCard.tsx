"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, ChevronDown, Dices, Play } from "lucide-react";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import {
  BOT_ARCHETYPES,
  botAvatar,
  BOT_PERSONAS,
  ROLES_BY_PLAYER_COUNT,
  DEFAULT_ROLE_CONFIGS,
  type BotArchetype,
  type BotDifficulty,
  type BotDifficultyPreset,
  type BotPace,
  type BotSeatConfig,
} from "@raja-rani/shared";
import { RoyalCard, type CardFold } from "@/components/darbar/RoyalCard";
import { RoyalButton } from "@/components/darbar/RoyalButton";
import { MandalaRing } from "@/components/darbar/ornaments";

type Mode = "SOLO" | "MIXED";
type Seat = Required<BotSeatConfig>;

const PRESETS: { id: BotDifficultyPreset; label: string }[] = [
  { id: "EASY", label: "Easy" },
  { id: "MEDIUM", label: "Medium" },
  { id: "HARD", label: "Hard" },
  { id: "MIXED", label: "Mixed Court" },
];
const PACES: { id: BotPace; label: string; hint: string }[] = [
  { id: "FAST", label: "Fast", hint: "0.6–1.2s" },
  { id: "NORMAL", label: "Normal", hint: "1.5–2.8s" },
  { id: "REALISTIC", label: "Realistic", hint: "2.5–4.5s" },
];
const LEVELS: BotDifficulty[] = ["EASY", "MEDIUM", "HARD"];
const LEVEL_LABEL: Record<BotDifficulty, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
const MIXED_ORDER: BotDifficulty[] = ["EASY", "MEDIUM", "HARD"];

const presetLevel = (preset: BotDifficultyPreset, i: number): BotDifficulty =>
  preset === "MIXED" ? MIXED_ORDER[i % 3] : preset;

function defaultSeats(count: number, preset: BotDifficultyPreset): Seat[] {
  return Array.from({ length: count }, (_, i) => ({
    name: BOT_PERSONAS[i % BOT_PERSONAS.length].name,
    archetype: BOT_PERSONAS[i % BOT_PERSONAS.length].archetype,
    difficulty: presetLevel(preset, i),
  }));
}

/** Lobby card: one click to a court of AI bots, solo or mixed with friends. */
export function PlayWithAiCard({
  index,
  onChime,
  className = "",
  fold,
}: {
  index: number;
  onChime: (strong?: boolean) => void;
  className?: string;
  fold?: CardFold;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("SOLO");
  const [size, setSize] = useState(5);
  const [mixedBots, setMixedBots] = useState(2);
  const [preset, setPreset] = useState<BotDifficultyPreset>("MEDIUM");
  const [pace, setPace] = useState<BotPace>("NORMAL");
  const [targetScore, setTargetScore] = useState(3000);
  const [rounds, setRounds] = useState(5);
  const [quickKulukkal, setQuickKulukkal] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [seats, setSeats] = useState<Seat[]>(() => defaultSeats(6, "MEDIUM"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const botCount = mode === "SOLO" ? size - 1 : Math.min(mixedBots, size - 1);
  const friendSeats = size - 1 - botCount;

  // A new preset re-levels every seat (custom names and faces stay)
  useEffect(() => {
    setSeats((prev) => prev.map((s, i) => ({ ...s, difficulty: presetLevel(preset, i) })));
  }, [preset]);

  const setBotTotal = (n: number) => {
    if (mode === "SOLO") setSize(Math.max(5, Math.min(7, n + 1)));
    else setMixedBots(Math.max(0, Math.min(size - 1, n)));
  };

  const updateSeat = (i: number, patch: Partial<Seat>) =>
    setSeats((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const randomizeSeat = (i: number) => {
    const used = new Set(seats.slice(0, botCount).map((s) => s.name));
    const free = BOT_PERSONAS.filter((p) => !used.has(p.name));
    const persona = (free.length ? free : BOT_PERSONAS)[Math.floor(Math.random() * (free.length || BOT_PERSONAS.length))];
    updateSeat(i, { name: persona.name, archetype: persona.archetype });
  };

  const launch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ai-matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          maxPlayers: size,
          botCount,
          preset,
          pace,
          targetScore,
          roundsToPlay: rounds,
          quickKulukkal,
          seats: customOpen ? seats.slice(0, botCount) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not open the AI court");
      router.push(`/game/${data.roomCode}`);
    } catch (err: any) {
      setError(err.message || "Could not open the AI court");
      setBusy(false);
    }
  };

  const deck = ROLES_BY_PLAYER_COUNT[size];

  return (
    <RoyalCard
      index={index}
      className={`darbar-slot-ai ${className}`}
      icon={<Bot className="w-6 h-6" />}
      title="Play with AI Bots"
      subtitle="Practise against royal bots, alone or with friends. Results never touch the ranked board."
      headingId="ai-heading"
      fold={fold}
      onHover={() => onChime()}
    >
      <form onSubmit={launch} className="darbar-ai">
        <div className="darbar-ai-col">
          <div>
            <span id="ai-mode-label" className="darbar-label">
              Court
            </span>
            <div className="darbar-seals" role="radiogroup" aria-labelledby="ai-mode-label">
              {(["SOLO", "MIXED"] as Mode[]).map((m) => (
                <RoyalButton
                  key={m}
                  variant="seal"
                  role="radio"
                  aria-checked={mode === m}
                  className={mode === m ? "is-active" : ""}
                  onClick={() => {
                    onChime();
                    setMode(m);
                  }}
                >
                  {m === "SOLO" ? "Solo vs AI" : "Mixed Room"}
                </RoyalButton>
              ))}
            </div>
          </div>

          <div>
            <span id="ai-size-label" className="darbar-label">
              Court Size
            </span>
            <div className="darbar-seals" role="radiogroup" aria-labelledby="ai-size-label">
              {[5, 6, 7].map((n) => (
                <RoyalButton
                  key={n}
                  variant="seal"
                  role="radio"
                  aria-checked={size === n}
                  className={size === n ? "is-active" : ""}
                  onClick={() => {
                    onChime();
                    setSize(n);
                    setMixedBots((b) => Math.min(b, n - 1));
                  }}
                >
                  {n} Seats
                </RoyalButton>
              ))}
            </div>
            <p className="darbar-ai-deck" aria-label="Roles in play">
              {deck.map((r) => DEFAULT_ROLE_CONFIGS[r].name.split(" ")[0]).join(" · ")}
            </p>
          </div>

          <div>
            <span id="ai-bots-label" className="darbar-label">
              AI Bots
            </span>
            <div className="darbar-stepper" role="group" aria-labelledby="ai-bots-label">
              <button
                type="button"
                className="darbar-stepper-btn"
                onClick={() => setBotTotal(botCount - 1)}
                disabled={mode === "SOLO" ? botCount <= 4 : botCount <= 0}
                aria-label="One bot fewer"
              >
                −
              </button>
              <output className="darbar-stepper-val" aria-live="polite">
                {botCount}
              </output>
              <button
                type="button"
                className="darbar-stepper-btn"
                onClick={() => setBotTotal(botCount + 1)}
                disabled={mode === "SOLO" ? botCount >= 6 : botCount >= size - 1}
                aria-label="One bot more"
              >
                +
              </button>
              <span className="darbar-thrones" aria-hidden="true">
                {Array.from({ length: size }, (_, i) => (
                  <span key={i} className={i === 0 ? "is-you" : i <= botCount ? "is-bot" : "is-open"} />
                ))}
              </span>
            </div>
            <p className="darbar-muted darbar-ai-note">
              You{botCount ? ` + ${botCount} bot${botCount > 1 ? "s" : ""}` : ""}
              {friendSeats > 0 ? ` + ${friendSeats} seat${friendSeats > 1 ? "s" : ""} for friends` : ""}
            </p>
          </div>

          <div>
            <span id="ai-level-label" className="darbar-label">
              Difficulty
            </span>
            <div className="darbar-seals darbar-seals--wrap" role="radiogroup" aria-labelledby="ai-level-label">
              {PRESETS.map((p) => (
                <RoyalButton
                  key={p.id}
                  variant="seal"
                  role="radio"
                  aria-checked={preset === p.id}
                  className={preset === p.id ? "is-active" : ""}
                  onClick={() => {
                    onChime();
                    setPreset(p.id);
                  }}
                >
                  {p.label}
                </RoyalButton>
              ))}
            </div>
          </div>
        </div>

        <div className="darbar-ai-col">
          <div>
            <span id="ai-pace-label" className="darbar-label">
              Bot Pace
            </span>
            <div className="darbar-seals" role="radiogroup" aria-labelledby="ai-pace-label">
              {PACES.map((p) => (
                <RoyalButton
                  key={p.id}
                  variant="seal"
                  role="radio"
                  aria-checked={pace === p.id}
                  className={pace === p.id ? "is-active" : ""}
                  title={`${p.hint} per move`}
                  onClick={() => {
                    onChime();
                    setPace(p.id);
                  }}
                >
                  {p.label}
                </RoyalButton>
              ))}
            </div>
          </div>

          <div className="darbar-ai-pair">
            <div>
              <label htmlFor="ai-target" className="darbar-label">
                Target Score
              </label>
              <input
                id="ai-target"
                type="number"
                min={1000}
                max={10000}
                step={500}
                value={targetScore}
                onChange={(e) => setTargetScore(Math.max(1000, Math.min(10000, Number(e.target.value) || 1000)))}
                className="darbar-input darbar-input--num"
              />
            </div>
            <div>
              <label htmlFor="ai-rounds" className="darbar-label">
                Rounds
              </label>
              <input
                id="ai-rounds"
                type="number"
                min={1}
                max={20}
                value={rounds}
                onChange={(e) => setRounds(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="darbar-input darbar-input--num"
              />
            </div>
          </div>

          <label htmlFor="ai-quick" className="darbar-check">
            <input
              id="ai-quick"
              type="checkbox"
              checked={quickKulukkal}
              onChange={(e) => setQuickKulukkal(e.target.checked)}
              className="sr-only"
            />
            <span className="darbar-check-box" aria-hidden="true" />
            <span>Brisk Kulukkal (2.5s instead of 7s)</span>
          </label>

          <button
            type="button"
            className="darbar-ai-toggle"
            aria-expanded={customOpen}
            aria-controls="ai-seats"
            onClick={() => setCustomOpen((o) => !o)}
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${customOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            Customize each bot
          </button>

          {error && (
            <p className="darbar-ai-error" role="alert">
              {error}
            </p>
          )}

          <RoyalButton type="submit" variant="decree" disabled={busy} onClick={() => onChime(true)}>
            {busy ? <MandalaRing className="darbar-btn-spinner" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {mode === "SOLO" ? "Summon the Court" : "Open Mixed Court"}
          </RoyalButton>
        </div>

        {customOpen && (
          <ul id="ai-seats" className="darbar-ai-seats" aria-label="Bot seats">
            {seats.slice(0, botCount).map((s, i) => (
              <li key={i} className="darbar-ai-seat">
                <PlayerAvatar avatar={botAvatar(s.name.trim(), s.archetype)} username={s.name} className="darbar-ai-seat-face" />
                <label className="sr-only" htmlFor={`seat-name-${i}`}>
                  Bot {i + 1} name
                </label>
                <input
                  id={`seat-name-${i}`}
                  className="darbar-input darbar-input--text darbar-ai-seat-name"
                  value={s.name}
                  maxLength={20}
                  onChange={(e) => updateSeat(i, { name: e.target.value })}
                />
                <button
                  type="button"
                  className="darbar-stepper-btn"
                  onClick={() => randomizeSeat(i)}
                  aria-label={`Random persona for bot ${i + 1}`}
                  title="Random persona"
                >
                  <Dices className="w-4 h-4" aria-hidden="true" />
                </button>
                <label className="sr-only" htmlFor={`seat-level-${i}`}>
                  Bot {i + 1} difficulty
                </label>
                <select
                  id={`seat-level-${i}`}
                  className="darbar-select"
                  value={s.difficulty}
                  onChange={(e) => updateSeat(i, { difficulty: e.target.value as BotDifficulty })}
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABEL[l]}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor={`seat-face-${i}`}>
                  Bot {i + 1} character
                </label>
                <select
                  id={`seat-face-${i}`}
                  className="darbar-select"
                  value={s.archetype}
                  onChange={(e) => updateSeat(i, { archetype: e.target.value as BotArchetype })}
                >
                  {(Object.keys(BOT_ARCHETYPES) as BotArchetype[]).map((a) => (
                    <option key={a} value={a}>
                      {BOT_ARCHETYPES[a].icon} {BOT_ARCHETYPES[a].label}
                    </option>
                  ))}
                </select>
              </li>
            ))}
            {botCount === 0 && <li className="darbar-muted">No bots in this court yet.</li>}
          </ul>
        )}
      </form>
    </RoyalCard>
  );
}
