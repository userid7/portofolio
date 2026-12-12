import { describe, expect, it } from "vitest";
import {
  buildHistory,
  chatReducer,
  errorMessage,
  initialChatState,
  isAsleepCode,
  isBusy,
  parseErrorCode,
  type ChatErrorCode,
  type ChatTurn,
} from "./chat";
import { wakeTime } from "./offline";

const start = (id: string, question: string) =>
  chatReducer(initialChatState, { type: "start", id, question });

describe("chatReducer", () => {
  it("builds a turn from step, proposal, and answer events and only announces the answer", () => {
    let s = start("t1", "Why did the line stop?");
    expect(isBusy(s)).toBe(true);
    expect(s.liveAnnouncement).toBe("");

    s = chatReducer(s, {
      type: "event",
      id: "t1",
      event: {
        type: "step",
        label: "Read the line status",
        tool: "getLineStatus",
        args: {},
        result: { ok: true, data: { packed: 4 } },
      },
    });
    expect(s.liveAnnouncement).toBe("");
    expect(s.turns[0]?.steps).toHaveLength(1);

    s = chatReducer(s, {
      type: "event",
      id: "t1",
      event: {
        type: "proposal",
        id: "p1",
        tool: "repairStation",
        args: { id: "capper" },
        change: "Repair the Capper",
      },
    });
    expect(s.liveAnnouncement).toBe("");
    expect(s.turns[0]?.proposals[0]?.state).toEqual({ status: "pending" });

    s = chatReducer(s, {
      type: "event",
      id: "t1",
      event: {
        type: "answer",
        text: "Capper is jammed. Press Apply to repair it.",
        model: "gemini-3.1-flash-lite",
        tick: 48,
      },
    });
    expect(isBusy(s)).toBe(false);
    expect(s.liveAnnouncement).toBe(
      "Capper is jammed. Press Apply to repair it.",
    );
    expect(s.turns[0]).toMatchObject({
      status: "done",
      answer: "Capper is jammed. Press Apply to repair it.",
      model: "gemini-3.1-flash-lite",
      tick: 48,
    });
  });

  it("handles asleep error codes, wake times, and offline answers", () => {
    const now = new Date("2026-06-10T15:00:00.000Z");
    const asleep: ChatErrorCode[] = [
      "daily_limit",
      "quota",
      "model_down",
      "region",
      "misconfigured",
      "network",
    ];
    for (const code of asleep) {
      expect(isAsleepCode(code)).toBe(true);
      const s = chatReducer(start(code, "Why did the line stop?"), {
        type: "fail",
        id: code,
        code,
        offlineAnswer: "Capper is stopped by a jam.",
        now,
      });
      const turn = s.turns[0];
      expect(turn?.status).toBe("asleep");
      expect(turn?.errorCode).toBe(code);
      expect(turn?.offlineAnswer).toBe("Capper is stopped by a jam.");
      const expectedWake =
        code === "daily_limit" || code === "quota"
          ? wakeTime(code, now).getTime()
          : null;
      expect(turn?.wakeAt?.getTime() ?? null).toBe(expectedWake);
      expect(isBusy(s)).toBe(false);
    }

    const streamErr = chatReducer(start("q1", "Free text"), {
      type: "event",
      id: "q1",
      event: { type: "error", code: "quota" },
      offlineAnswer: null,
      now,
    });
    expect(streamErr.turns[0]?.status).toBe("asleep");
    expect(streamErr.turns[0]?.wakeAt?.getTime()).toBe(
      wakeTime("quota", now).getTime(),
    );
    expect(streamErr.turns[0]?.offlineAnswer).toBeNull();
  });

  it("handles non-asleep errors without setting asleep status or offline answers", () => {
    const transient: ChatErrorCode[] = [
      "rate_limited",
      "timeout",
      "bad_request",
      "turnstile",
      "turnstile_expired",
      "forbidden",
    ];
    for (const code of transient) {
      expect(isAsleepCode(code)).toBe(false);
      const s = chatReducer(start(code, "Why did the line stop?"), {
        type: "fail",
        id: code,
        code,
        offlineAnswer: "Should be ignored",
      });
      expect(s.turns[0]?.status).toBe("error");
      expect(s.turns[0]?.wakeAt).toBeNull();
      expect(s.turns[0]?.offlineAnswer).toBeNull();
      expect(errorMessage(code)).not.toBe("The assistant is asleep.");
    }
  });

  it("applies and dismisses proposals only while pending", () => {
    let s = start("t1", "Fix it");
    for (const id of ["p1", "p2", "p3"]) {
      s = chatReducer(s, {
        type: "event",
        id: "t1",
        event: {
          type: "proposal",
          id,
          tool: "repairStation",
          args: { id: "capper" },
          change: "Repair the Capper",
        },
      });
    }
    s = chatReducer(s, {
      type: "apply",
      turnId: "t1",
      proposalId: "p1",
      ok: true,
      message: "Started an 8 second repair on Capper.",
    });
    s = chatReducer(s, {
      type: "apply",
      turnId: "t1",
      proposalId: "p2",
      ok: false,
      message: "Capper is healthy and does not need repair.",
    });
    s = chatReducer(s, { type: "dismiss", turnId: "t1", proposalId: "p3" });
    s = chatReducer(s, { type: "dismiss", turnId: "t1", proposalId: "p1" });

    const props = s.turns[0]?.proposals ?? [];
    expect(props[0]?.state).toEqual({
      status: "applied",
      message: "Started an 8 second repair on Capper.",
    });
    expect(props[1]?.state).toEqual({
      status: "not_applicable",
      message: "Capper is healthy and does not need repair.",
    });
    expect(props[2]?.state).toEqual({ status: "dismissed" });
  });
});

describe("buildHistory and parseErrorCode", () => {
  it("keeps the last 4 finished turns and clips questions to 500 and answers to 1000 chars", () => {
    const done = (i: number, qLen = 10, aLen = 10): ChatTurn => ({
      id: String(i),
      question: `Q${i}-`.padEnd(qLen, "x"),
      steps: [],
      proposals: [],
      answer: `A${i}-`.padEnd(aLen, "y"),
      model: "m1",
      tick: i,
      errorCode: null,
      wakeAt: null,
      offlineAnswer: null,
      status: "done",
    });
    const turns: ChatTurn[] = [
      done(1),
      { ...done(2), status: "asleep", answer: null },
      done(3),
      done(4),
      done(5, 650, 1200),
      done(6),
      { ...done(7), status: "streaming", answer: null },
      done(8),
    ];

    const history = buildHistory(turns);
    expect(history).toHaveLength(4);
    expect(history.map((h) => h.q.slice(0, 2))).toEqual([
      "Q4",
      "Q5",
      "Q6",
      "Q8",
    ]);
    expect(history[1]?.q).toHaveLength(500);
    expect(history[1]?.a).toHaveLength(1000);
  });

  it("validates known server error codes", () => {
    expect(parseErrorCode("daily_limit")).toBe("daily_limit");
    expect(parseErrorCode("rate_limited")).toBe("rate_limited");
    expect(parseErrorCode("unknown")).toBeNull();
    expect(parseErrorCode(429)).toBeNull();
  });
});
