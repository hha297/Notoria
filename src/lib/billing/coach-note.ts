import { z } from "zod";
import { getLocale, getTranslations } from "next-intl/server";
import { AI_OUTPUT_TOKENS } from "@/lib/ai/bounds";
import { createOpenAiClient } from "@/lib/ai/openai-client";
import {
  buildDeterministicCoachNote,
  coachFactsForPrompt,
  hashCoachFacts,
  type CoachFacts,
  type CoachNoteTranslator,
} from "@/lib/billing/coach-model";
import { aiSystemPrompt } from "@/lib/ai/system-prompt";

const NOTE_TTL_MS = 30 * 60 * 1000;
const NOTE_CACHE_VERSION = "v4";

const aiNoteSchema = z.object({
  summary: z.string().trim().min(1).max(600),
});

type NoteCacheEntry = {
  hash: string;
  note: string;
  expiresAt: number;
};

const noteCache = new Map<string, NoteCacheEntry>();

function cacheKey(userId: string, workspaceId: string) {
  return `${NOTE_CACHE_VERSION}:${userId}:${workspaceId}`;
}

export function clearCoachNoteCache() {
  noteCache.clear();
}

async function coachNoteTranslator(): Promise<CoachNoteTranslator> {
  const t = await getTranslations("coach.note");
  return (key, values) => t(key, values);
}

export async function resolveCoachNote(input: {
  userId: string;
  workspaceId: string;
  facts: CoachFacts;
  forceRefresh?: boolean;
}): Promise<{ note: string; source: "ai" | "deterministic" }> {
  const hash = hashCoachFacts(input.facts);
  const key = cacheKey(input.userId, input.workspaceId);
  const cached = noteCache.get(key);
  if (
    !input.forceRefresh &&
    cached &&
    cached.hash === hash &&
    cached.expiresAt > Date.now()
  ) {
    return { note: cached.note, source: "ai" };
  }

  const locale = await getLocale();
  const aiNote = await generateAiCoachNote(input.facts, locale);
  const tNote = await coachNoteTranslator();
  const note = aiNote ?? buildDeterministicCoachNote(input.facts, tNote);
  const source = aiNote ? "ai" : "deterministic";

  if (aiNote) {
    noteCache.set(key, {
      hash,
      note: aiNote,
      expiresAt: Date.now() + NOTE_TTL_MS,
    });
  } else {
    noteCache.delete(key);
  }

  return { note, source };
}

async function generateAiCoachNote(facts: CoachFacts, locale: string) {
  const client = createOpenAiClient({ timeoutMs: 20_000, requireKey: false });
  if (!client) return null;

  try {
    const system = await aiSystemPrompt(
      [
        "You write a short Learning Coach note for a language learner.",
        "Address the learner as you. Never call the learner Notoria or any product name.",
        "Return JSON only: {\"summary\":\"...\"}.",
        "Use only the supplied facts. Do not invent metrics, scores, words, levels, or activities.",
        "Never treat a CEFR label as the learner's assessed ability — session CEFR is a practice target, not a grade.",
        "Do not diagnose ability or claim improvement without evidence.",
        "If a fact is missing or zero, do not invent a stand-in value.",
        "Keep the summary to 2 or 3 concise sentences.",
        "Recommendations are chosen separately; do not invent new practice destinations.",
        `Write the summary in the learner's UI language (BCP-47: ${locale}).`,
      ].join(" "),
    );

    const response = await client.chat.completions.create({
      model: "gpt-5.6-luna",
      reasoning_effort: "none",
      temperature: 0.2,
      max_completion_tokens: AI_OUTPUT_TOKENS.coachNote,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(coachFactsForPrompt(facts)) },
      ],
    });

    const raw = response.choices[0]?.message?.content?.trim();
    if (!raw) return null;
    const parsed = aiNoteSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return parsed.data.summary;
  } catch {
    return null;
  }
}
