import type { FetchFn } from "./gemini";

export const DUMMY_TURNSTILE_SECRET = "1x0000000000000000000000000000000AA";
const ENC = new TextEncoder();

/** Verify a Cloudflare Turnstile token, skipping action/hostname checks for the dummy test secret. */
export async function verifyTurnstile(opts: {
  fetch: FetchFn;
  secret: string;
  token: string;
  remoteIp: string;
  requestUrl: string;
}): Promise<boolean> {
  if (!opts.token.trim()) return false;
  const form = new URLSearchParams({
    secret: opts.secret,
    response: opts.token,
  });
  if (opts.remoteIp.trim()) form.set("remoteip", opts.remoteIp.trim());
  try {
    const res = await opts.fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      },
    );
    if (!res.ok) return false;
    const data: unknown = await res.json();
    if (
      typeof data !== "object" ||
      data === null ||
      Array.isArray(data) ||
      (data as Record<string, unknown>).success !== true
    ) {
      return false;
    }
    if (opts.secret === DUMMY_TURNSTILE_SECRET) return true;
    const obj = data as Record<string, unknown>;
    const host = new URL(opts.requestUrl).hostname.toLowerCase();
    return (
      obj.action === "assistant" &&
      typeof obj.hostname === "string" &&
      obj.hostname.toLowerCase() === host
    );
  } catch {
    return false;
  }
}

function parseV6Part(part: string): string[] {
  if (!part) return [];
  const items = part.split(":");
  const last = items.at(-1);
  if (!last?.includes(".")) return items;
  const octs = last.split(".").map(Number);
  if (
    octs.length !== 4 ||
    octs.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return items;
  }
  const hi = (((octs[0] ?? 0) << 8) | (octs[1] ?? 0)).toString(16);
  const lo = (((octs[2] ?? 0) << 8) | (octs[3] ?? 0)).toString(16);
  return [...items.slice(0, -1), hi, lo];
}

/** Normalize an IPv4 address whole or an IPv6 address to its canonical /64 prefix. */
export function normalizeIp(raw: string): string {
  const clean =
    raw
      .trim()
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .split("%")[0]
      ?.trim() ?? "";
  if (!clean) return "unknown";
  if (!clean.includes(":")) return clean;
  const mapped = clean.match(
    /^(?:::ffff:|(?:0+:){5}ffff:)(\d+\.\d+\.\d+\.\d+)$/,
  );
  if (mapped?.[1]) return mapped[1];

  const halves = clean.split("::");
  if (halves.length > 2) return clean;
  const left = parseV6Part(halves[0] ?? "");
  const right = halves.length === 2 ? parseV6Part(halves[1] ?? "") : [];
  const fill =
    halves.length === 2 ? Math.max(0, 8 - left.length - right.length) : 0;
  const groups = [...left, ...Array<string>(fill).fill("0"), ...right];
  if (groups.length !== 8) return clean;
  return groups
    .slice(0, 4)
    .map((g) => g.padStart(4, "0"))
    .join(":");
}

/** Compute hex HMAC-SHA256 of normalized IPv4 or IPv6 /64 prefix using subtle crypto. */
export async function visitorHash(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    ENC.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    ENC.encode(normalizeIp(ip)),
  );
  return Array.from(new Uint8Array(sig), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
