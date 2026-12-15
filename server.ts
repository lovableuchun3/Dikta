import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error("GEMINI_API_KEY topilmadi. Settings > Secrets bo‘limida API kalitni tekshiring."),
      { status: 500 }
    );
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  const audioAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  return { ai, audioAi };
}

let cachedClients: ReturnType<typeof getClients> | null = null;
function clients() {
  if (!cachedClients) {
    cachedClients = getClients();
  }
  return cachedClients;
}

function normalizeWordToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

/**
 * Splits verbatim STT output into crisp 2-7s clause segments and assigns proportional timestamps
 * anchored to [offsetSec, offsetSec + durationSec].
 */
function splitVerbatimIntoTimedSegments(
  verbatimText: string,
  durationSec: number,
  offsetSec: number
) {
  const cleaned = verbatimText.trim().replace(/\s+/g, " ");
  if (!cleaned) return [];

  // Split by sentence punctuation first, then chunk overly long sentences (> 16 words)
  const rawSentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const clauses: string[] = [];

  for (const sent of rawSentences) {
    const words = sent.split(/\s+/).filter(Boolean);
    if (words.length <= 16) {
      clauses.push(sent);
    } else {
      for (let i = 0; i < words.length; i += 14) {
        clauses.push(words.slice(i, i + 14).join(" "));
      }
    }
  }

  const totalDur = durationSec > 0 ? durationSec : Math.max(4, clauses.length * 3.5);
  const clauseWeights = clauses.map((c) => Math.max(3, c.length));
  const totalWeight = clauseWeights.reduce((a, b) => a + b, 0) || 1;

  let cursor = offsetSec;
  return clauses.map((text, idx) => {
    const slice = (clauseWeights[idx] / totalWeight) * totalDur;
    const absStart = cursor;
    const absEnd = cursor + slice;
    cursor = absEnd;

    const rawTokens = text.split(/\s+/).filter(Boolean);
    const wordWeights = rawTokens.map((t) => Math.max(2, normalizeWordToken(t).length || t.length));
    const wordWeightSum = wordWeights.reduce((a, b) => a + b, 0) || 1;
    const segSpan = Math.max(0.25, absEnd - absStart);

    let wCursor = absStart;
    const words = rawTokens.map((w, wIdx) => {
      const wSlice = (wordWeights[wIdx] / wordWeightSum) * segSpan;
      const wStart = Number(wCursor.toFixed(2));
      const wEnd = Number((wCursor + wSlice).toFixed(2));
      wCursor += wSlice;
      return {
        word: w,
        norm: normalizeWordToken(w),
        startSec: wStart,
        endSec: wEnd,
        segmentIndex: idx,
      };
    });

    return {
      index: idx,
      startSec: Number(absStart.toFixed(2)),
      endSec: Number(absEnd.toFixed(2)),
      speaker: "Speaker 1",
      text,
      words,
    };
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const status = Number(anyErr?.status || anyErr?.code) || 500;
  const msg = String(anyErr?.message || "Noma'lum server xatoligi");

  if (status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API kaliti yaroqsiz yoki ruxsat berilmagan. Settings > Secrets bo‘limidan tekshiring.",
    };
  }
  if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "So‘rovlar limiti vaqtincha to‘ldi (429). Birozdan so‘ng qayta urinib ko‘ring.",
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: msg };
}

async function createServer() {
  const app = express();

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  /**
   * High-speed, verbatim audio transcription using gemini-3.5-transcribe (v1beta audioAi).
   * Runs on ~45s silence-split chunks in ~1-2s per chunk, with proportional clause timestamps.
   */
  app.post(
    "/api/transcribe",
    express.raw({ type: "application/octet-stream", limit: "50mb" }),
    async (req, res) => {
      try {
        const buffer = req.body as Buffer;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          res.status(400).json({ error: "Audio fayl bo‘sh yoki noto‘g‘ri formatda yuborildi." });
          return;
        }

        const mimeType = String(req.headers["x-mime-type"] || "audio/wav");
        const fileName = decodeURIComponent(String(req.headers["x-file-name"] || "audio.wav"));
        const durationSec = Number(req.headers["x-duration-sec"] || 0);
        const chunkStartSec = Number(req.headers["x-chunk-start"] || 0);
        const base64Audio = buffer.toString("base64");

        const { ai, audioAi } = clients();

        let verbatimText = "";
        try {
          const stt = await audioAi.interactions.create({
            model: "gemini-3.5-transcribe",
            input: [
              {
                type: "audio",
                data: base64Audio,
                mime_type: mimeType,
              },
              {
                type: "text",
                text: "Transcribe this English audio 100% verbatim. Keep EVERY spoken word, contraction, number, and conversational filler (such as hmm, mhm, uh-huh, um, uh, oh, ok, okay, yeah, well) exactly as spoken with natural sentence punctuation. Return only the spoken English transcript, or empty string if silent.",
              },
            ],
            store: false,
          });
          verbatimText = (stt.output_text || "").trim();
        } catch (sttErr: unknown) {
          const parsed = formatApiError(sttErr);
          if (parsed.status === 403 || parsed.status === 429) {
            res.status(parsed.status).json({ error: parsed.message });
            return;
          }
          // Fallback to fast multimodal model if audio format wasn't accepted by transcribe
          const fallback = await ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            input: [
              {
                type: "audio",
                data: base64Audio,
                mime_type: mimeType,
              },
              {
                type: "text",
                text: "Transcribe every spoken English word verbatim with punctuation. Output only the spoken transcript.",
              },
            ],
            store: false,
          });
          verbatimText = (fallback.output_text || "").trim();
        }

        // Guard against silent/no-speech hallucinations
        const cleaned = verbatimText.replace(/^\[?(silence|no speech|music|inaudible)\]?$/i, "").trim();
        const segments = cleaned
          ? splitVerbatimIntoTimedSegments(cleaned, durationSec, chunkStartSec)
          : [];

        res.json({
          fileName,
          durationSec: durationSec || segments[segments.length - 1]?.endSec || 0,
          language: "en",
          fullText: segments.map((s) => s.text).join(" "),
          segments,
          createdAt: Date.now(),
        });
      } catch (err) {
        const parsed = formatApiError(err);
        res.status(parsed.status).json({ error: parsed.message });
      }
    }
  );

  /**
   * Fast non-spoiling dictation hint using gemini-3.5-flash-lite
   */
  app.post("/api/tutor/hint", express.json({ limit: "2mb" }), async (req, res) => {
    try {
      const {
        issue,
        userContextText,
        transcriptWindow,
        hintLevel = 1,
        question = "",
      } = req.body || {};

      if (!issue || !transcriptWindow) {
        res.status(400).json({ error: "Maslahat uchun yetarli ma'lumot yuborilmadi." });
        return;
      }

      const { ai } = clients();

      const prompt = `Xato turi: ${issue.kind} (${issue.severity})
Talaba yozgan qism: "${userContextText || ""}"
Xato belgilangan so‘z: "${issue.userWord || "(tushib qolgan)"}"
Audioning shu joyidagi yashirin matn: "${transcriptWindow}"
YASHIRIN maqsad so‘z (1-2-darajada AYTMA!): "${issue.expectedWord || ""}"
Oldingi so‘zlar: "${issue.contextBefore || ""}"
Keyingi so‘zlar: "${issue.contextAfter || ""}"
Maslahat darajasi: ${hintLevel}
Talaba savoli: "${question || "Bu xatoni topishimga yordam bering"}"`;

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: prompt,
        system_instruction: `Sen Dikta AI Ustozsan. Juda qisqa va lo‘nda javob ber (faqat 1–2 ta qisqa gap, ortiqcha hikoya qilma).
To‘g‘ri inglizcha so‘zni darhol ko‘rsat va nega shunday eshitilishini bir jumlada tushuntir (o‘zbek tilida, lotin yozuvida).`,
        store: false,
      });

      res.json({
        hint: (interaction.output_text || "").trim(),
      });
    } catch (err) {
      const parsed = formatApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  /**
   * Fast SSE-streaming multi-turn Gemini chatbot (gemini-3.5-flash-lite default, or gemini-4-hydrogen for deep mode)
   */
  app.post("/api/tutor/chat", express.json({ limit: "2mb" }), async (req, res) => {
    try {
      const {
        messages = [],
        currentAudioSec = 0,
        userFullText = "",
        nearbyTranscriptWindow = "",
        issuesSummary = "",
        deepMode = false,
      } = req.body || {};

      const lastUserMessage = [...messages]
        .reverse()
        .find((m: { role: string }) => m.role === "user");
      if (!lastUserMessage) {
        res.status(400).json({ error: "Savol matni bo‘sh." });
        return;
      }

      const { ai } = clients();

      const historyText = messages
        .slice(-10)
        .map((m: { role: string; text: string }) =>
          `${m.role === "user" ? "Talaba" : "AI Ustoz"}: ${m.text}`
        )
        .join("\n");

      const prompt = `Audio vaqti: ${Math.floor(currentAudioSec / 60)}:${String(
        Math.floor(currentAudioSec % 60)
      ).padStart(2, "0")}
Audioning shu atrofdagi yashirin matni:
"""
${nearbyTranscriptWindow || "(Audio hali yuklanmagan)"}
"""

Talaba daftaridagi oxirgi yozuv:
"""
${userFullText.slice(-800) || "(Hali yozilmagan)"}
"""

Aniqlangan xatolar:
${issuesSummary || "Hozircha jiddiy xato yo‘q."}

Suhbat tarixi:
${historyText}`;

      const selectedModel = deepMode ? "gemini-4-hydrogen" : "gemini-3.5-flash-lite";

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const stream = await ai.interactions.create({
        model: selectedModel,
        input: prompt,
        system_instruction: `Sen Dikta AI Ustozsan — ingliz tili listening va script diktant bo‘yicha tez, lo‘nda va samimiy o‘zbek tilidagi (lotin yozuvi) yordamchisan.
QOIDALAR:
- Talaba biror xato yoki tushunarsiz joy haqida so‘rasa, qiynamasdan o‘sha joydagi aniq inglizcha so‘z/iborani darhol ko‘rsat va nega shunday eshitilishini (masalan, linked speech, qisqartma yoki talaffuz xususiyati) qisqa tushuntir.
- Butun audioni boshidan oxirigacha birdaniga ko‘chirib tashlama; faqat talaba so‘rayotgan qism yoki xato bo‘yicha aniq javob ber.
- Javoblar juda qisqa, tushunarli va amaliy bo‘lsin (2–4 gap).`,
        ...(deepMode ? { generation_config: { thinking_level: "low" as const } } : {}),
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (
          event.event_type === "step.delta" &&
          event.delta.type === "text" &&
          event.delta.text
        ) {
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const parsed = formatApiError(err);
      if (!res.headersSent) {
        res.status(parsed.status).json({ error: parsed.message });
      } else {
        res.write(`data: ${JSON.stringify({ error: parsed.message })}\n\n`);
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Dikta server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
