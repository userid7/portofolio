import type { HistoryTurn } from "./toolTurn";
import { parseSnapshot, type Snapshot } from "./snapshot";
export {
  DUMMY_TURNSTILE_SECRET,
  normalizeIp,
  verifyTurnstile,
  visitorHash,
} from "./visitor";

export const MAX_BODY_BYTES = 8192;
const [MAX_Q, MAX_HISTORY] = [500, 4];
const BODY_KEYS = ["question", "history", "snapshot", "turnstileToken"];
const ENC = new TextEncoder();

export const BLOCKED_REGIONS: ReadonlySet<string> = new Set(
  (
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE " +
    "IS LI NO GB CH"
  ).split(" "),
);

export interface AssistantRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: { get(name: string): string | null };
  readonly cf?: { readonly country?: unknown };
  text(): Promise<string>;
}

export type ErrorCode =
  | "bad_request"
  | "forbidden"
  | "region"
  | "turnstile"
  | "daily_limit"
  | "misconfigured";

export interface CheckError {
  readonly status: number;
  readonly code: ErrorCode;
  readonly message: string;
}

export interface ParsedBody {
  readonly question: string;
  readonly history: readonly HistoryTurn[];
  readonly snapshot: Snapshot;
  readonly turnstileToken: string;
}

const err = (status: number, code: ErrorCode, message: string): CheckError => ({
  status,
  code,
  message,
});

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function hasExactKeys(o: Record<string, unknown>, keys: readonly string[]) {
  return (
    Object.keys(o).every((k) => keys.includes(k)) &&
    keys.every((k) => Object.hasOwn(o, k))
  );
}

/** Require POST method (405 otherwise). */
export function checkMethod(req: AssistantRequest): CheckError | null {
  return req.method === "POST"
    ? null
    : err(405, "bad_request", "Method not allowed.");
}

/** Require application/json Content-Type (400 otherwise). */
export function checkContentType(req: AssistantRequest): CheckError | null {
  const ct = req.headers.get("content-type")?.trim().toLowerCase() ?? "";
  const mime = ct.split(";", 1)[0]?.trim() ?? "";
  return mime === "application/json"
    ? null
    : err(400, "bad_request", "Content-Type must be application/json.");
}

/** Require numeric Content-Length (411) at most 8192 bytes (413). */
export function checkContentLength(req: AssistantRequest): CheckError | null {
  const raw = req.headers.get("content-length")?.trim() ?? "";
  if (!/^\d+$/.test(raw)) {
    return err(411, "bad_request", "Content-Length header is required.");
  }
  const len = Number(raw);
  return Number.isSafeInteger(len) && len <= MAX_BODY_BYTES
    ? null
    : err(413, "bad_request", "Request body exceeds 8192 bytes.");
}

/** Require Origin header to match one of the comma-separated ALLOWED_ORIGINS. */
export function checkOrigin(
  req: AssistantRequest,
  allowedOrigins: string,
): CheckError | null {
  const origin = req.headers.get("origin")?.trim() ?? "";
  const allowed = allowedOrigins
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return origin && allowed.includes(origin)
    ? null
    : err(403, "forbidden", "Origin not allowed.");
}

/** Reject requests from EEA, UK, or Switzerland; allow missing cf in local dev. */
export function checkRegion(req: AssistantRequest): CheckError | null {
  const country = req.cf?.country;
  if (
    typeof country === "string" &&
    BLOCKED_REGIONS.has(country.toUpperCase())
  ) {
    return err(
      403,
      "region",
      "The AI assistant is not offered in your region.",
    );
  }
  return null;
}

/** Parse and validate request JSON body shape and embedded snapshot. */
export function parseRequestBody(
  rawText: string,
): { ok: true; body: ParsedBody } | { ok: false; error: CheckError } {
  const bad = (message: string, status = 400) => ({
    ok: false as const,
    error: err(status, "bad_request", message),
  });
  if (ENC.encode(rawText).byteLength > MAX_BODY_BYTES) {
    return bad("Request body exceeds 8192 bytes.", 413);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    return bad("Invalid JSON body.");
  }
  if (!isObj(raw) || !hasExactKeys(raw, BODY_KEYS)) {
    return bad("Invalid request body shape.");
  }
  const question = typeof raw.question === "string" ? raw.question.trim() : "";
  if (question.length < 1 || question.length > MAX_Q) {
    return bad("Question must be 1 to 500 characters.");
  }
  if (!Array.isArray(raw.history) || raw.history.length > MAX_HISTORY) {
    return bad("History must have at most 4 turns.");
  }
  const history: HistoryTurn[] = [];
  for (const item of raw.history) {
    if (
      !isObj(item) ||
      !hasExactKeys(item, ["q", "a"]) ||
      typeof item.q !== "string" ||
      typeof item.a !== "string"
    ) {
      return bad("Invalid history turn.");
    }
    history.push({ q: item.q, a: item.a });
  }
  if (typeof raw.turnstileToken !== "string") {
    return bad("turnstileToken must be a string.");
  }
  const snap = parseSnapshot(raw.snapshot);
  if (!snap.ok) return bad(snap.error);
  return {
    ok: true,
    body: {
      question,
      history,
      snapshot: snap.snapshot,
      turnstileToken: raw.turnstileToken,
    },
  };
}
