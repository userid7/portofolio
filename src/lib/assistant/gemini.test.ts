import { describe, expect, it } from "vitest";
import { TOOLS } from "../factory/tools";
import { callModel, toModelTools, type FetchFn } from "./gemini";

describe("toModelTools", () => {
  it("maps all factory tools and drops additionalProperties", () => {
    const mapped = toModelTools();
    expect(mapped).toHaveLength(TOOLS.length);
    for (const tool of mapped) {
      expect(tool.type).toBe("function");
      expect("additionalProperties" in tool.function.parameters).toBe(false);
    }
    expect(JSON.stringify(mapped)).not.toContain("additionalProperties");
    expect(mapped.map((t) => t.function.name)).toEqual(
      TOOLS.map((t) => t.name),
    );
  });
});

describe("callModel", () => {
  it("sends key only in Authorization header, sets expected params, and omits undefined tools", async () => {
    let seenUrl = "";
    let seenHeaders: Record<string, string> = {};
    let seenBody: Record<string, unknown> = {};
    const stubFetch: FetchFn = async (url, init) => {
      seenUrl = url;
      seenHeaders = init?.headers ?? {};
      seenBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: "Line ok.",
                extra_content: { google: { thought_signature: "sig-1" } },
              },
            },
          ],
        }),
        { status: 200 },
      );
    };

    const res = await callModel({
      fetch: stubFetch,
      baseUrl: "https://example.test/v1beta/openai/",
      key: "secret-api-key",
      model: "gemini-3.1-flash-lite",
      messages: [{ role: "user", content: "Status?" }],
      tools: undefined,
    });

    expect(seenUrl).toBe("https://example.test/v1beta/openai/chat/completions");
    expect(seenUrl).not.toContain("secret-api-key");
    expect(seenHeaders.Authorization).toBe("Bearer secret-api-key");
    expect("tools" in seenBody).toBe(false);
    expect(seenBody.max_tokens).toBe(800);
    expect(seenBody.temperature).toBe(0.2);
    expect(seenBody.reasoning_effort).toBe("low");
    expect(res).toEqual({
      ok: true,
      finishReason: "stop",
      message: {
        role: "assistant",
        content: "Line ok.",
        extra_content: { google: { thought_signature: "sig-1" } },
      },
    });
  });

  it("maps 429 daily quota, plain 429 rate limit, 503/401/403 down, 400 bad, and abort timeout", async () => {
    const cases: Array<{
      name: string;
      status: number;
      body: string;
      expected: string;
    }> = [
      {
        name: "429 PerDay",
        status: 429,
        body: "Quota exceeded for quota metric PerDay",
        expected: "quota",
      },
      {
        name: "429 per day",
        status: 429,
        body: "Requests per day exhausted",
        expected: "quota",
      },
      {
        name: "429 daily",
        status: 429,
        body: "Daily limit reached",
        expected: "quota",
      },
      {
        name: "plain 429",
        status: 429,
        body: "Too many requests per minute",
        expected: "rate",
      },
      { name: "503", status: 503, body: "unavailable", expected: "down" },
      { name: "401", status: 401, body: "unauthorized", expected: "down" },
      { name: "403", status: 403, body: "forbidden", expected: "down" },
      { name: "400", status: 400, body: "invalid request", expected: "bad" },
    ];

    for (const c of cases) {
      const res = await callModel({
        fetch: async () => new Response(c.body, { status: c.status }),
        baseUrl: "https://example.test",
        key: "k",
        model: "m",
        messages: [{ role: "user", content: "hi" }],
        tools: toModelTools(),
      });
      expect(res, c.name).toEqual({ ok: false, kind: c.expected });
    }

    const controller = new AbortController();
    controller.abort();
    const aborted = await callModel({
      fetch: async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      },
      baseUrl: "https://example.test",
      key: "k",
      model: "m",
      messages: [{ role: "user", content: "hi" }],
      tools: undefined,
      signal: controller.signal,
    });
    expect(aborted).toEqual({ ok: false, kind: "timeout" });
  });
});
