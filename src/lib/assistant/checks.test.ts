import { describe, expect, it } from "vitest";
import { createFactory } from "../factory/factory";
import { createRng } from "../lab/rng";
import {
  DUMMY_TURNSTILE_SECRET,
  checkContentLength,
  checkContentType,
  checkMethod,
  checkOrigin,
  checkRegion,
  normalizeIp,
  parseRequestBody,
  verifyTurnstile,
  visitorHash,
  type AssistantRequest,
} from "./checks";
import { toSnapshot } from "./snapshot";

function makeReq(opts: {
  method?: string;
  headers?: Record<string, string>;
  cf?: { country?: unknown };
  url?: string;
}): AssistantRequest {
  const h = new Headers(opts.headers);
  return {
    method: opts.method ?? "POST",
    url: opts.url ?? "https://hanan.dev/api/assistant",
    headers: h,
    cf: opts.cf,
    text: async () => "",
  };
}

function validBodyObj() {
  const state = createFactory(createRng(42));
  return {
    question: "Why did the line stop?",
    history: [{ q: "Hi", a: "Hello" }],
    snapshot: toSnapshot(state),
    turnstileToken: "tok-123",
  };
}

describe("request checks", () => {
  it("enforces method, content-type, content-length, origin, and region", () => {
    expect(checkMethod(makeReq({ method: "GET" }))?.status).toBe(405);
    expect(checkMethod(makeReq({ method: "POST" }))).toBeNull();

    expect(
      checkContentType(makeReq({ headers: { "content-type": "text/plain" } }))
        ?.status,
    ).toBe(400);
    expect(
      checkContentType(
        makeReq({
          headers: { "content-type": "application/json; charset=utf-8" },
        }),
      ),
    ).toBeNull();

    expect(checkContentLength(makeReq({}))?.status).toBe(411);
    expect(
      checkContentLength(makeReq({ headers: { "content-length": "8193" } }))
        ?.status,
    ).toBe(413);
    expect(
      checkContentLength(makeReq({ headers: { "content-length": "1024" } })),
    ).toBeNull();

    expect(
      checkOrigin(
        makeReq({ headers: { origin: "https://evil.example" } }),
        "https://hanan.dev, http://localhost:8788",
      )?.status,
    ).toBe(403);
    expect(
      checkOrigin(
        makeReq({ headers: { origin: "http://localhost:8788" } }),
        "https://hanan.dev, http://localhost:8788",
      ),
    ).toBeNull();

    expect(checkRegion(makeReq({ cf: { country: "DE" } }))).toEqual({
      status: 403,
      code: "region",
      message: "The AI assistant is not offered in your region.",
    });
    expect(checkRegion(makeReq({ cf: { country: "GB" } }))?.status).toBe(403);
    expect(checkRegion(makeReq({ cf: { country: "CH" } }))?.status).toBe(403);
    expect(checkRegion(makeReq({ cf: { country: "NO" } }))?.status).toBe(403);
    expect(checkRegion(makeReq({ cf: { country: "US" } }))).toBeNull();
    expect(checkRegion(makeReq({}))).toBeNull();
  });

  it("validates body JSON, question trim/length, history limit, and snapshot", () => {
    const ok = validBodyObj();
    expect(parseRequestBody(JSON.stringify(ok)).ok).toBe(true);

    expect(parseRequestBody("{bad").ok).toBe(false);
    expect(
      parseRequestBody(JSON.stringify({ ...ok, question: "   " })).ok,
    ).toBe(false);
    expect(
      parseRequestBody(JSON.stringify({ ...ok, question: "x".repeat(501) })).ok,
    ).toBe(false);
    expect(
      parseRequestBody(
        JSON.stringify({
          ...ok,
          history: Array.from({ length: 5 }, () => ({ q: "a", a: "b" })),
        }),
      ).ok,
    ).toBe(false);
    expect(
      parseRequestBody(JSON.stringify({ ...ok, snapshot: { broken: true } }))
        .ok,
    ).toBe(false);
    const tooBig = parseRequestBody(
      JSON.stringify({ ...ok, turnstileToken: "a".repeat(8200) }),
    );
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.error.status).toBe(413);
  });

  it("verifies Turnstile action and hostname except with dummy test secret", async () => {
    let seenForm = "";
    const okDummy = await verifyTurnstile({
      fetch: async (_url, init) => {
        seenForm = String(init?.body ?? "");
        return new Response(
          JSON.stringify({ success: true, hostname: "example.com" }),
          { status: 200 },
        );
      },
      secret: DUMMY_TURNSTILE_SECRET,
      token: "tok",
      remoteIp: "1.2.3.4",
      requestUrl: "https://hanan.dev/api/assistant",
    });
    expect(okDummy).toBe(true);
    expect(seenForm).toContain("remoteip=1.2.3.4");

    const wrongHost = await verifyTurnstile({
      fetch: async () =>
        new Response(
          JSON.stringify({
            success: true,
            action: "assistant",
            hostname: "other.example",
          }),
          { status: 200 },
        ),
      secret: "live-secret",
      token: "tok",
      remoteIp: "1.2.3.4",
      requestUrl: "https://hanan.dev/api/assistant",
    });
    expect(wrongHost).toBe(false);

    const okLive = await verifyTurnstile({
      fetch: async () =>
        new Response(
          JSON.stringify({
            success: true,
            action: "assistant",
            hostname: "hanan.dev",
          }),
          { status: 200 },
        ),
      secret: "live-secret",
      token: "tok",
      remoteIp: "1.2.3.4",
      requestUrl: "https://hanan.dev/api/assistant",
    });
    expect(okLive).toBe(true);
  });

  it("normalizes IPv6 addresses to their /64 prefix and computes consistent HMAC hashes", async () => {
    expect(normalizeIp("203.0.113.5")).toBe("203.0.113.5");
    expect(normalizeIp("2001:db8:85a3::1")).toBe("2001:0db8:85a3:0000");
    expect(normalizeIp("2001:0db8:85a3:0000:abcd:ef12:3456:7890")).toBe(
      "2001:0db8:85a3:0000",
    );
    expect(normalizeIp("2001:db8:85a3:1::2")).toBe("2001:0db8:85a3:0001");

    const h1 = await visitorHash("2001:db8:85a3::1", "hmac-secret");
    const h2 = await visitorHash("2001:0db8:85a3:0000:ffff::9", "hmac-secret");
    const h3 = await visitorHash("2001:db8:85a3:1::1", "hmac-secret");
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});
