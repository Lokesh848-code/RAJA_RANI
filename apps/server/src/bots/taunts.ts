/**
 * Optional flavour for bot table talk. Bots never need this to play: the
 * deduction engine is local and free. With BOT_TAUNTS_PROVIDER=ollama|gemini
 * a model may reword a built-in line; any failure or slow answer falls back
 * to the built-in line. The model is only ever told the line's mood and the
 * bot's name, never a chit or anything hidden.
 */

type Provider = "none" | "ollama" | "gemini";

const provider = (): Provider => {
  const v = (process.env.BOT_TAUNTS_PROVIDER || "none").toLowerCase();
  return v === "ollama" || v === "gemini" ? v : "none";
};

const TIMEOUT_MS = 1800;

function clean(text: string | undefined, fallback: string): string {
  const line = (text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^["'\s]+|["'\s]+$/g, "")
    .trim()
    .slice(0, 140);
  return line.length >= 3 ? line : fallback;
}

function prompt(botName: string, line: string): string {
  return (
    `You are ${botName}, a witty courtier at a royal Indian palace card game. ` +
    `Rephrase this table remark in one short sentence (under 20 words), same meaning and mood, no emojis: "${line}"`
  );
}

async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fn(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

export async function flavourLine(botName: string, line: string): Promise<string> {
  const which = provider();
  if (which === "none") return line;
  try {
    if (which === "ollama") {
      const base = process.env.OLLAMA_URL || "http://localhost:11434";
      const model = process.env.OLLAMA_MODEL || "llama3.2";
      const res = await withTimeout((signal) =>
        fetch(`${base}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model, prompt: prompt(botName, line), stream: false }),
          signal,
        })
      );
      if (!res.ok) return line;
      const data = (await res.json()) as { response?: string };
      return clean(data.response, line);
    }
    const key = process.env.GEMINI_API_KEY;
    if (!key) return line;
    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const res = await withTimeout((signal) =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt(botName, line) }] }] }),
        signal,
      })
    );
    if (!res.ok) return line;
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return clean(data.candidates?.[0]?.content?.parts?.[0]?.text, line);
  } catch {
    return line;
  }
}
