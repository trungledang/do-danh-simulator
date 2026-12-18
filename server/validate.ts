import { EMAIL_LIMITS, GAME, type ChatLang, type ChatMessage, type Difficulty } from "../shared/contract";

export const MAX_HISTORY = 20;
const MAX_HISTORY_TEXT = 1000;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false, error }) as const;

export function parseScenarioId(v: unknown): Result<string> {
  return typeof v === "string" && v.length > 0
    ? { ok: true, value: v }
    : fail("Thiếu scenarioId");
}

export function parseScore(v: unknown): Result<number> {
  return Number.isInteger(v) &&
    (v as number) >= GAME.LOSE_SCORE &&
    (v as number) <= GAME.WIN_SCORE
    ? { ok: true, value: v as number }
    : fail("score phải là số nguyên 0..100");
}

export function parseDifficulty(v: unknown): Result<Difficulty | undefined> {
  if (v === undefined) return { ok: true, value: undefined };
  return v === "easy" || v === "medium" || v === "hard"
    ? { ok: true, value: v }
    : fail("difficulty phải là easy | medium | hard");
}

export function parseChatLang(v: unknown): Result<ChatLang> {
  if (v === undefined) return { ok: true, value: "vi" };
  return v === "vi" || v === "en"
    ? { ok: true, value: v }
    : fail("chatLang phải là vi | en");
}

export function parseMessage(v: unknown): Result<string> {
  if (typeof v !== "string") return fail("Thiếu tin nhắn");
  const text = v.trim();
  if (text.length === 0) return fail("Tin nhắn không được để trống");
  if (text.length > GAME.MAX_MESSAGE_LENGTH)
    return fail(`Tin nhắn tối đa ${GAME.MAX_MESSAGE_LENGTH} ký tự`);
  return { ok: true, value: text };
}

// W3 email: thân thư dài hơn tin chat; tiêu đề tuỳ chọn (thiếu thì bị trừ điểm nhẹ, không phải lỗi).
export function parseEmailBody(v: unknown): Result<string> {
  if (typeof v !== "string") return fail("Thiếu nội dung thư");
  const text = v.trim();
  if (text.length === 0) return fail("Thư không được để trống");
  if (text.length > EMAIL_LIMITS.body)
    return fail(`Thân thư tối đa ${EMAIL_LIMITS.body} ký tự`);
  return { ok: true, value: text };
}

/** undefined, null hoặc chuỗi rỗng = không có tiêu đề. */
export function parseEmailSubject(v: unknown): Result<string | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (typeof v !== "string") return fail("Tiêu đề thư phải là chữ");
  const text = v.trim();
  if (text.length > EMAIL_LIMITS.subject)
    return fail(`Tiêu đề thư tối đa ${EMAIL_LIMITS.subject} ký tự`);
  return { ok: true, value: text === "" ? undefined : text };
}

export function parseHistory(v: unknown): Result<ChatMessage[]> {
  if (!Array.isArray(v) || v.length > MAX_HISTORY)
    return fail(`history phải là mảng tối đa ${MAX_HISTORY} tin`);
  for (const m of v) {
    const ok =
      typeof m === "object" &&
      m !== null &&
      (m.role === "user" || m.role === "partner") &&
      typeof m.text === "string" &&
      m.text.length <= MAX_HISTORY_TEXT;
    if (!ok) return fail("history có tin nhắn không hợp lệ");
  }
  return { ok: true, value: v as ChatMessage[] };
}

export const countTurnsUsed = (history: ChatMessage[]) =>
  history.filter((m) => m.role === "user").length;

export interface ParsedTurn {
  scenarioId: string;
  score: number;
  history: ChatMessage[];
  message: string;
  difficulty?: Difficulty;
  chatLang: ChatLang;
}

// Gom các lỗi theo thứ tự trường; lỗi đầu tiên được trả về.
export function parseTurnRequest(body: unknown): Result<ParsedTurn> {
  const b = (body ?? {}) as Record<string, unknown>;
  const scenarioId = parseScenarioId(b.scenarioId);
  if (!scenarioId.ok) return scenarioId;
  const score = parseScore(b.score);
  if (!score.ok) return score;
  const history = parseHistory(b.history);
  if (!history.ok) return history;
  const message = parseMessage(b.message);
  if (!message.ok) return message;
  const difficulty = parseDifficulty(b.difficulty);
  if (!difficulty.ok) return difficulty;
  const chatLang = parseChatLang(b.chatLang);
  if (!chatLang.ok) return chatLang;
  return {
    ok: true,
    value: {
      scenarioId: scenarioId.value,
      score: score.value,
      history: history.value,
      message: message.value,
      difficulty: difficulty.value,
      chatLang: chatLang.value,
    },
  };
}

export interface ParsedHint {
  scenarioId: string;
  score: number;
  history: ChatMessage[];
  chatLang: ChatLang;
}

export function parseHintRequest(body: unknown): Result<ParsedHint> {
  const b = (body ?? {}) as Record<string, unknown>;
  const scenarioId = parseScenarioId(b.scenarioId);
  if (!scenarioId.ok) return scenarioId;
  const score = parseScore(b.score);
  if (!score.ok) return score;
  const history = parseHistory(b.history);
  if (!history.ok) return history;
  const chatLang = parseChatLang(b.chatLang);
  if (!chatLang.ok) return chatLang;
  return {
    ok: true,
    value: {
      scenarioId: scenarioId.value,
      score: score.value,
      history: history.value,
      chatLang: chatLang.value,
    },
  };
}
