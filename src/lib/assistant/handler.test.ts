import { describe, expect, it } from "vitest";
import { createFactory, injectFault } from "../factory/factory";
import { createRng } from "../lab/rng";
import {
  DUMMY_TURNSTILE_SECRET,
  visitorHash,
  type AssistantRequest,
} from "./checks";
import type { FetchFn } from "./gemini";
import {
  handleAssistant,
  type AssistantDeps,
  type AssistantEnv,
  type KvStore,
} from "./handler";
import { wakeTime } from "./offline";
import { toSnapshot } from "./snapshot";

interface KvPutRecord {
  key: string;
  value: string;
  options?: { expiration?: number; expirationTtl?: number };
}

class StubKv implements KvStore {
  readonly data = new Map<string, string>();
  readonly puts: KvPutRecord[] = [];
  throwOnGet = false;
  throwOnPut = false;

  async get(key: string): Promise<string | null> {
    if (this.throwOnGet) throw new Error("KV read failed");
    return this.data.get(key) ?? null;
  }

  async put(
    key: string,
    value: string,
    options?: { expiration?: number; expirationTtl?: number },
  ): Promise<void> {
    if (this.throwOnPut) throw new Error("KV write failed");
    this.puts.push({ key, value, options });
    this.data.set(key, value);
  }
}

const NOW_MS = Date.UTC(2026, 5, 10, 15, 0, 0);

function baseEnv(overrides: Partial<AssistantEnv> = {}): AssistantEnv {
  return {
    GEMINI_API_KEY: "gemini-key",
    GEMINI_MODELS: "m1,m2",
    SITE_CAP: "250",
    ALLOWED_ORIGINS: "http://localhost:8788",
    TURNSTILE_SECRET: DUMMY_TURNSTILE_SECRET,
    VISITOR_HMAC_SECRET: "hmac-secret",
    ...overrides,
  };
}

function makeBody(question = "Why did the line stop?") {
  const state = injectFault(createFactory(createRng(42)), "capper", "jam");
  return JSON.stringify({
    question,
    history: [],
    snapshot: toSnapshot(state),
    turnstileToken: "ok-token",
  });
}

function makeRequest(opts: {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  cf?: { country?: unknown };
}): AssistantRequest {
  const body = opts.body ?? makeBody();
  const headers = new Headers({
    "content-type": "application/json",
    "content-length": String(new TextEncoder().encode(body).byteLength),
    origin: "http://localhost:8788",
    "cf-connecting-ip": "203.0.113.10",
    ...opts.headers,
  });
  return {
    method: opts.method ?? "POST",
    url: "http://localhost:8788/api/assistant",
    headers,
    cf: opts.cf,
    text: async () => body,
  };
}

function makeDeps(opts: {
  kv?: KvStore;
  turnstileSuccess?: boolean;
  onModelCall?: (model: string) => Promise<Response>;
}): { deps: AssistantDeps; pending: Promise<unknown>[]; modelCalls: string[] } {
  const pending: Promise<unknown>[] = [];
  const modelCalls: string[] = [];
  const fetch: FetchFn = async (url, init) => {
    if (url.includes("turnstile")) {
      return new Response(
        JSON.stringify({ success: opts.turnstileSuccess ?? true }),
        { status: 200 },
      );
    }
    const parsed = JSON.parse(String(init?.body ?? "{}")) as { model: string };
    modelCalls.push(parsed.model);
    if (opts.onModelCall) return opts.onModelCall(parsed.model);
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: "Capper is jammed." },
          },
        ],
      }),
      { status: 200 },
    );
  };
  return {
    deps: {
      fetch,
      kv: opts.kv,
      now: () => NOW_MS,
      waitUntil: (p) => pending.push(p),
    },
    pending,
    modelCalls,
  };
}

describe("handleAssistant", () => {
  it("returns pre-stream status errors in order", async () => {
    const kv = new StubKv();
    const { deps } = makeDeps({ kv });

    const r405 = await handleAssistant(
      makeRequest({ method: "GET" }),
      baseEnv(),
      deps,
    );
    expect(r405.status).toBe(405);
    expect(r405.headers.get("allow")).toBe("POST");

    const rCt = await handleAssistant(
      makeRequest({ headers: { "content-type": "text/plain" } }),
      baseEnv(),
      deps,
    );
    expect(rCt.status).toBe(400);
    expect(await rCt.json()).toMatchObject({ code: "bad_request" });

    const noLenReq = makeRequest({});
    (noLenReq.headers as Headers).delete("content-length");
    expect((await handleAssistant(noLenReq, baseEnv(), deps)).status).toBe(411);

    const r413 = await handleAssistant(
      makeRequest({ headers: { "content-length": "9000" } }),
      baseEnv(),
      deps,
    );
    expect(r413.status).toBe(413);

    const r403Origin = await handleAssistant(
      makeRequest({ headers: { origin: "https://other.example" } }),
      baseEnv(),
      deps,
    );
    expect(r403Origin.status).toBe(403);
    expect(await r403Origin.json()).toMatchObject({ code: "forbidden" });

    const r500 = await handleAssistant(
      makeRequest({}),
      baseEnv({ GEMINI_API_KEY: "" }),
      deps,
    );
    expect(r500.status).toBe(500);
    expect(await r500.json()).toMatchObject({ code: "misconfigured" });

    const r500Kv = await handleAssistant(
      makeRequest({}),
      baseEnv(),
      makeDeps({ kv: undefined }).deps,
    );
    expect(r500Kv.status).toBe(500);

    const rRegion = await handleAssistant(
      makeRequest({ cf: { country: "DE" } }),
      baseEnv(),
      deps,
    );
    expect(rRegion.status).toBe(403);
    expect(await rRegion.json()).toMatchObject({ code: "region" });

    const failTs = makeDeps({ kv, turnstileSuccess: false });
    const rTurnstile = await handleAssistant(
      makeRequest({}),
      baseEnv(),
      failTs.deps,
    );
    expect(rTurnstile.status).toBe(403);
    expect(await rTurnstile.json()).toMatchObject({ code: "turnstile" });
  });

  it("blocks at visitor cap, site cap, and when KV throws without calling any model", async () => {
    const kv = new StubKv();
    const vHash = await visitorHash("203.0.113.10", "hmac-secret");
    kv.data.set(`v:${vHash}:2026-06-10`, "12");
    const capped = makeDeps({ kv });
    const rCap = await handleAssistant(makeRequest({}), baseEnv(), capped.deps);
    expect(rCap.status).toBe(429);
    expect(await rCap.json()).toMatchObject({ code: "daily_limit" });
    expect(capped.modelCalls).toHaveLength(0);

    const siteKv = new StubKv();
    siteKv.data.set("site:2026-06-10", "50");
    const siteCapped = makeDeps({ kv: siteKv });
    const rSiteCap = await handleAssistant(
      makeRequest({}),
      baseEnv({ SITE_CAP: "50" }),
      siteCapped.deps,
    );
    expect(rSiteCap.status).toBe(429);
    expect(await rSiteCap.json()).toMatchObject({ code: "daily_limit" });
    expect(siteCapped.modelCalls).toHaveLength(0);

    const brokenKv = new StubKv();
    brokenKv.throwOnGet = true;
    const broken = makeDeps({ kv: brokenKv });
    const rKvErr = await handleAssistant(
      makeRequest({}),
      baseEnv(),
      broken.deps,
    );
    expect(rKvErr.status).toBe(429);
    expect(await rKvErr.json()).toMatchObject({ code: "daily_limit" });
    expect(broken.modelCalls).toHaveLength(0);
  });

  it("rejects bad JSON, invalid snapshot, and oversized body past Content-Length", async () => {
    const kv = new StubKv();
    const { deps } = makeDeps({ kv });

    const badJson = await handleAssistant(
      makeRequest({ body: "{bad" }),
      baseEnv(),
      deps,
    );
    expect(badJson.status).toBe(400);
    expect(await badJson.json()).toMatchObject({ code: "bad_request" });

    const spoofedLen = await handleAssistant(
      makeRequest({
        body: JSON.stringify({
          question: "hi",
          history: [],
          snapshot: {},
          turnstileToken: "x".repeat(8200),
        }),
        headers: { "content-length": "100" },
      }),
      baseEnv(),
      deps,
    );
    expect(spoofedLen.status).toBe(413);
    expect(await spoofedLen.json()).toMatchObject({ code: "bad_request" });
  });

  it("streams NDJSON events, skips dead models, persists real call count, and marks quota models dead", async () => {
    const kv = new StubKv();
    kv.data.set("dead:m1", "1");
    let turn = 0;
    const { deps, pending, modelCalls } = makeDeps({
      kv,
      onModelCall: async (model) => {
        turn++;
        if (model === "m2" && turn === 1) {
          return new Response("Daily limit PerDay reached", { status: 429 });
        }
        if (turn === 2) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  finish_reason: "tool_calls",
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: "c1",
                        type: "function",
                        function: { name: "getLineStatus", arguments: "{}" },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                finish_reason: "stop",
                message: { role: "assistant", content: "Capper has a jam." },
              },
            ],
          }),
          { status: 200 },
        );
      },
    });

    const res = await handleAssistant(
      makeRequest({}),
      baseEnv({ GEMINI_MODELS: "m1,m2,m3" }),
      deps,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/x-ndjson");
    expect(res.headers.get("cache-control")).toBe("no-store, no-transform");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();

    const text = await res.text();
    const lines = text
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines.map((l) => l.type)).toEqual(["step", "answer"]);
    expect(lines[1]).toMatchObject({
      type: "answer",
      text: "Capper has a jam.",
      model: "m3",
    });

    await Promise.all(pending);
    expect(modelCalls).toEqual(["m2", "m3", "m3"]);
    const vHash = await visitorHash("203.0.113.10", "hmac-secret");
    expect(kv.data.get(`v:${vHash}:2026-06-10`)).toBe("3");
    expect(kv.data.get("site:2026-06-10")).toBe("3");
    expect(kv.data.get("dead:m2")).toBe("1");
    const deadPut = kv.puts.find((p) => p.key === "dead:m2");
    expect(deadPut?.options?.expiration).toBe(
      Math.floor(wakeTime("quota", new Date(NOW_MS)).getTime() / 1000),
    );
    const visitorPut = kv.puts.find((p) => p.key.startsWith("v:"));
    expect(visitorPut?.options?.expirationTtl).toBe(172_800);
  });

  it("swallows KV write errors in waitUntil", async () => {
    const kv = new StubKv();
    kv.throwOnPut = true;
    const { deps, pending } = makeDeps({ kv });
    const res = await handleAssistant(makeRequest({}), baseEnv(), deps);
    expect(res.status).toBe(200);
    await res.text();
    await expect(Promise.all(pending)).resolves.toBeDefined();
  });
});
