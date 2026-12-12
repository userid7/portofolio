import { describe, expect, it } from "vitest";
import {
  createFactory,
  injectFault,
  stepFactory,
  type FactoryState,
} from "../factory/factory";
import { createRng } from "../lab/rng";
import type { FetchFn } from "./gemini";
import { runLoop, type AssistantEvent } from "./loop";

function makeLine(jamCapper = false): FactoryState {
  const rng = createRng(42);
  let state = createFactory(rng);
  if (jamCapper) state = injectFault(state, "capper", "jam");
  for (let i = 0; i < 4; i++) state = stepFactory(state, rng);
  return state;
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
  });
}

function toolReply(
  calls: Array<Record<string, unknown>>,
  extraMsg: Record<string, unknown> = {},
) {
  return {
    choices: [
      {
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: calls,
          ...extraMsg,
        },
      },
    ],
  };
}

function textReply(content: string | null, finishReason = "stop") {
  return {
    choices: [
      { finish_reason: finishReason, message: { role: "assistant", content } },
    ],
  };
}

describe("runLoop", () => {
  it("emits steps for read tools and echoes assistant message verbatim with extra_content", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    const assistantMsg = {
      role: "assistant",
      content: null,
      extra_content: { msg_sig: "top" },
      tool_calls: [
        {
          id: "call_1",
          type: "function",
          extra_content: { google: { thought_signature: "sig-xyz" } },
          function: { name: "getLineStatus", arguments: "{}" },
        },
        {
          type: "function",
          extra_content: { google: { thought_signature: "sig-2" } },
          function: { name: "explainAlarm", arguments: '{"id":"capper"}' },
        },
      ],
    };
    let turn = 0;
    const stubFetch: FetchFn = async (_url, init) => {
      seenBodies.push(
        JSON.parse(String(init?.body)) as Record<string, unknown>,
      );
      turn++;
      if (turn === 1) {
        return jsonRes({
          choices: [{ finish_reason: "tool_calls", message: assistantMsg }],
        });
      }
      return jsonRes(textReply("The Capper stopped due to a jam."));
    };

    const events: AssistantEvent[] = [];
    const state = makeLine(true);
    const res = await runLoop({
      question: "Why did the line stop?",
      history: [],
      state,
      config: { apiKey: "k", models: ["m1"] },
      deps: { fetch: stubFetch, now: () => 1000 },
      emit: (e) => events.push(e),
    });

    expect(res).toEqual({ calls: 2, quotaModels: [], outcome: "answer" });
    expect(events.map((e) => e.type)).toEqual(["step", "step", "answer"]);
    expect(events[0]).toMatchObject({
      type: "step",
      label: "Read the line status",
      tool: "getLineStatus",
    });
    expect(events[1]).toMatchObject({
      type: "step",
      label: "Explained the Capper alarm",
      tool: "explainAlarm",
    });
    expect(events[2]).toEqual({
      type: "answer",
      text: "The Capper stopped due to a jam.",
      model: "m1",
      tick: state.tick,
    });

    const secondMsgs = seenBodies[1]?.messages as Array<
      Record<string, unknown>
    >;
    const echoed = secondMsgs.find((m) => m.role === "assistant");
    expect(echoed?.extra_content).toEqual({ msg_sig: "top" });
    const echoedCalls = echoed?.tool_calls as Array<Record<string, unknown>>;
    expect(echoedCalls[0]).toEqual(assistantMsg.tool_calls[0]);
    expect(echoedCalls[1]?.extra_content).toEqual({
      google: { thought_signature: "sig-2" },
    });
    expect(typeof echoedCalls[1]?.id).toBe("string");
  });

  it("uses the model's own text next to an act-only call and adds the Apply hint", async () => {
    const events: AssistantEvent[] = [];
    await runLoop({
      question: "Did you fix it?",
      history: [],
      state: makeLine(true),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async () =>
          jsonRes(
            toolReply(
              [
                {
                  id: "c1",
                  type: "function",
                  function: {
                    name: "repairStation",
                    arguments: '{"id":"capper"}',
                  },
                },
              ],
              { content: "Not yet. The Capper is still jammed." },
            ),
          ),
        now: () => 1000,
      },
      emit: (e) => events.push(e),
    });
    expect(events.at(-1)).toMatchObject({
      type: "answer",
      text: "Not yet. The Capper is still jammed. Press Apply on the card.",
    });
  });

  it("short-circuits an act-only turn after one model call and formats singular and plural", async () => {
    const events1: AssistantEvent[] = [];
    const res1 = await runLoop({
      question: "Repair the capper",
      history: [],
      state: makeLine(true),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async () =>
          jsonRes(
            toolReply([
              {
                id: "c1",
                type: "function",
                function: {
                  name: "repairStation",
                  arguments: '{"id":"capper"}',
                },
              },
            ]),
          ),
        now: () => 1000,
      },
      emit: (e) => events1.push(e),
    });
    expect(res1).toEqual({ calls: 1, quotaModels: [], outcome: "answer" });
    expect(events1).toEqual([
      {
        type: "proposal",
        id: "p1",
        tool: "repairStation",
        args: { id: "capper" },
        change: "Repair the Capper",
      },
      {
        type: "answer",
        text: "I suggest 1 change. Press Apply on the card.",
        model: "m1",
        tick: 4,
      },
    ]);

    const events2: AssistantEvent[] = [];
    const res2 = await runLoop({
      question: "Break capper and slow to 80%",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async () =>
          jsonRes(
            toolReply([
              {
                id: "c1",
                type: "function",
                function: { name: "setLineSpeed", arguments: '{"percent":80}' },
              },
              {
                id: "c2",
                type: "function",
                function: {
                  name: "injectFault",
                  arguments: '{"id":"capper","kind":"jam"}',
                },
              },
            ]),
          ),
        now: () => 1000,
      },
      emit: (e) => events2.push(e),
    });
    expect(res2.calls).toBe(1);
    expect(events2.filter((e) => e.type === "proposal")).toHaveLength(2);
    expect(events2[1]).toMatchObject({
      type: "proposal",
      id: "p2",
      change: "Break the Capper with a jam",
    });
    expect(events2[2]).toMatchObject({
      type: "answer",
      text: "I suggest 2 changes. Press Apply on each card.",
    });
  });

  it("produces no proposal for healthy repair or unchanged speed and sends tool message to model", async () => {
    const seenToolMsgs: string[] = [];
    let call = 0;
    const events: AssistantEvent[] = [];
    const res = await runLoop({
      question: "Repair capper and set speed to 100%",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async (_url, init) => {
          call++;
          const body = JSON.parse(String(init?.body)) as {
            messages: Array<{ role: string; content: string }>;
          };
          for (const m of body.messages) {
            if (m.role === "tool") seenToolMsgs.push(m.content);
          }
          if (call === 1) {
            return jsonRes(
              toolReply([
                {
                  id: "c1",
                  type: "function",
                  function: {
                    name: "repairStation",
                    arguments: '{"id":"capper"}',
                  },
                },
                {
                  id: "c2",
                  type: "function",
                  function: {
                    name: "setLineSpeed",
                    arguments: '{"percent":100}',
                  },
                },
              ]),
            );
          }
          return jsonRes(
            textReply("Capper is healthy and speed is already 100%."),
          );
        },
        now: () => 1000,
      },
      emit: (e) => events.push(e),
    });

    expect(res.calls).toBe(2);
    expect(events.some((e) => e.type === "proposal")).toBe(false);
    expect(seenToolMsgs.some((m) => m.includes("healthy"))).toBe(true);
    expect(seenToolMsgs.some((m) => m.includes("already 100%"))).toBe(true);
  });

  it("falls through rate limit to next model, stays on it, and skips dead models", async () => {
    const modelsCalled: string[] = [];
    let step = 0;
    const events: AssistantEvent[] = [];
    const res = await runLoop({
      question: "Check capper",
      history: [],
      state: makeLine(false),
      config: {
        apiKey: "k",
        models: ["m-dead", "m1", "m2"],
        deadModels: new Set(["m-dead"]),
      },
      deps: {
        fetch: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as { model: string };
          modelsCalled.push(body.model);
          step++;
          if (step === 1) return jsonRes("too fast", 429);
          if (step === 2) {
            return jsonRes(
              toolReply([
                {
                  id: "c1",
                  type: "function",
                  function: {
                    name: "getStation",
                    arguments: '{"id":"capper"}',
                  },
                },
              ]),
            );
          }
          return jsonRes(textReply("Capper is running."));
        },
        now: () => 1000,
      },
      emit: (e) => events.push(e),
    });

    expect(res).toEqual({ calls: 3, quotaModels: [], outcome: "answer" });
    expect(modelsCalled).toEqual(["m1", "m2", "m2"]);
    expect(events[0]).toMatchObject({
      type: "step",
      label: "Checked the Capper",
    });
    expect(events[1]).toMatchObject({ type: "answer", model: "m2" });
  });

  it("handles empty length response, quota error aggregation, 4th call without tools, and grounding guard", async () => {
    const quotaEvents: AssistantEvent[] = [];
    const qRes = await runLoop({
      question: "Status?",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1", "m2"] },
      deps: {
        fetch: async () => jsonRes("Quota PerDay exceeded", 429),
        now: () => 1000,
      },
      emit: (e) => quotaEvents.push(e),
    });
    expect(qRes).toEqual({
      calls: 2,
      quotaModels: ["m1", "m2"],
      outcome: "error",
    });
    expect(quotaEvents).toEqual([{ type: "error", code: "quota" }]);

    let lengthCalls = 0;
    const emptyEvents: AssistantEvent[] = [];
    await runLoop({
      question: "Status?",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1", "m2"] },
      deps: {
        fetch: async () => {
          lengthCalls++;
          return lengthCalls === 1
            ? jsonRes(textReply("", "length"))
            : jsonRes(textReply("All good."));
        },
        now: () => 1000,
      },
      emit: (e) => emptyEvents.push(e),
    });
    expect(emptyEvents).toEqual([
      { type: "answer", text: "All good.", model: "m2", tick: 4 },
    ]);

    const toolsFlags: boolean[] = [];
    let callNum = 0;
    const mixedEvents: AssistantEvent[] = [];
    await runLoop({
      question: "Check and slow to 80%",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          toolsFlags.push("tools" in body);
          callNum++;
          if (callNum === 1) {
            return jsonRes(
              toolReply([
                {
                  id: "c1",
                  type: "function",
                  function: { name: "getLineStatus", arguments: "{}" },
                },
                {
                  id: "c2",
                  type: "function",
                  function: {
                    name: "setLineSpeed",
                    arguments: '{"percent":80}',
                  },
                },
              ]),
            );
          }
          if (callNum < 4) {
            return jsonRes(
              toolReply([
                {
                  id: `r${callNum}`,
                  type: "function",
                  function: {
                    name: "getStation",
                    arguments: '{"id":"filler"}',
                  },
                },
              ]),
            );
          }
          return jsonRes(textReply("I have set the speed to 80%."));
        },
        now: () => 1000,
      },
      emit: (e) => mixedEvents.push(e),
    });

    expect(toolsFlags).toEqual([true, true, true, false]);
    const final = mixedEvents.at(-1);
    expect(final?.type).toBe("answer");
    if (final?.type === "answer") {
      expect(final.text).toContain(
        "Nothing has changed yet. Press Apply on the card.",
      );
    }
  });

  it("emits timeout when the 25s wall budget runs out", async () => {
    let clock = 0;
    const events: AssistantEvent[] = [];
    const res = await runLoop({
      question: "Status?",
      history: [],
      state: makeLine(false),
      config: { apiKey: "k", models: ["m1", "m2"] },
      deps: {
        fetch: async () => {
          clock += 26_000;
          const err = new Error("Aborted");
          err.name = "AbortError";
          throw err;
        },
        now: () => clock,
      },
      emit: (e) => events.push(e),
    });
    expect(res.outcome).toBe("error");
    expect(events).toEqual([{ type: "error", code: "timeout" }]);
  });

  it("produces no proposal when injectFault fails and clips history and long answers", async () => {
    const seenMessages: Array<{ role: string; content: string }> = [];
    let call = 0;
    const events: AssistantEvent[] = [];
    const history = Array.from({ length: 6 }, (_, i) => ({
      q: `q${i}-${"x".repeat(600)}`,
      a: `a${i}-${"y".repeat(1200)}`,
    }));

    const res = await runLoop({
      question: `Ask-${"z".repeat(600)}`,
      history,
      state: makeLine(true),
      config: { apiKey: "k", models: ["m1"] },
      deps: {
        fetch: async (_url, init) => {
          call++;
          const body = JSON.parse(String(init?.body)) as {
            messages: Array<{ role: string; content: string }>;
          };
          if (call === 1) {
            seenMessages.push(...body.messages);
            return jsonRes(
              toolReply([
                {
                  id: "c1",
                  type: "function",
                  function: {
                    name: "injectFault",
                    arguments: '{"id":"capper","kind":"bearing"}',
                  },
                },
              ]),
            );
          }
          return jsonRes(textReply("W".repeat(1200)));
        },
        now: () => 1000,
      },
      emit: (e) => events.push(e),
    });

    expect(res.calls).toBe(2);
    expect(events.some((e) => e.type === "proposal")).toBe(false);
    // system + 4 turns (8 msgs) + current question = 10 messages
    expect(seenMessages).toHaveLength(10);
    expect(seenMessages[1]?.content.startsWith("q2-")).toBe(true);
    expect(seenMessages[1]?.content).toHaveLength(500);
    expect(seenMessages[2]?.content).toHaveLength(1000);
    expect(seenMessages[9]?.content).toHaveLength(500);
    const ans = events.at(-1);
    expect(ans?.type).toBe("answer");
    if (ans?.type === "answer") expect(ans.text).toHaveLength(1000);
  });
});
