import { describe, expect, it } from "vitest";
import {
  ANSWER_LINGER_MS,
  INITIAL_HELPER_INFO,
  JOB_DURATION_MS,
  helperHoverText,
  helperMood,
  helperMoodAt,
  type HelperMood,
  type HelperMoodInput,
} from "./helper";

const BASE: HelperMoodInput = {
  busy: false,
  hasSteps: false,
  lastStatus: "none",
  answeredAgoMs: null,
  job: null,
};

describe("helperMood", () => {
  it("returns idle by default and after done or error without recent activity", () => {
    expect(helperMood(BASE)).toBe("idle");
    expect(helperMood({ ...BASE, lastStatus: "done" })).toBe("idle");
    expect(helperMood({ ...BASE, lastStatus: "error" })).toBe("idle");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: ANSWER_LINGER_MS,
      }),
    ).toBe("idle");
  });

  it("returns job while job.sinceMs is in [0, 6000) and expires at 6000 ms", () => {
    expect(helperMood({ ...BASE, job: { id: "capper", sinceMs: 0 } })).toBe(
      "job",
    );
    expect(
      helperMood({
        ...BASE,
        job: { id: "palletizer", sinceMs: JOB_DURATION_MS - 1 },
      }),
    ).toBe("job");
    expect(
      helperMood({
        ...BASE,
        job: { id: "capper", sinceMs: JOB_DURATION_MS },
      }),
    ).toBe("idle");
    expect(helperMood({ ...BASE, job: { id: "capper", sinceMs: -1 } })).toBe(
      "idle",
    );
  });

  it("returns thinking when busy without steps", () => {
    expect(helperMood({ ...BASE, busy: true, hasSteps: false })).toBe(
      "thinking",
    );
  });

  it("returns answering when busy with steps or answered under 4000 ms ago", () => {
    expect(helperMood({ ...BASE, busy: true, hasSteps: true })).toBe(
      "answering",
    );
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: 0,
      }),
    ).toBe("answering");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: ANSWER_LINGER_MS - 1,
      }),
    ).toBe("answering");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: ANSWER_LINGER_MS,
      }),
    ).toBe("idle");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: -1,
      }),
    ).toBe("idle");
  });

  it("returns asleep when lastStatus is asleep and stays asleep until a later question succeeds", () => {
    expect(helperMood({ ...BASE, lastStatus: "asleep" })).toBe("asleep");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "asleep",
        answeredAgoMs: ANSWER_LINGER_MS + 5000,
      }),
    ).toBe("asleep");

    // Once a later question finishes with "done", the helper wakes up via answering then idle.
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: 100,
      }),
    ).toBe("answering");
    expect(
      helperMood({
        ...BASE,
        lastStatus: "done",
        answeredAgoMs: ANSWER_LINGER_MS,
      }),
    ).toBe("idle");
  });

  it("enforces priority order: job > thinking > answering > asleep > idle", () => {
    // job beats thinking, answering, asleep
    expect(
      helperMood({
        busy: true,
        hasSteps: false,
        lastStatus: "asleep",
        answeredAgoMs: 500,
        job: { id: "filler", sinceMs: 1000 },
      }),
    ).toBe("job");
    expect(
      helperMood({
        busy: true,
        hasSteps: true,
        lastStatus: "asleep",
        answeredAgoMs: 500,
        job: { id: "packer", sinceMs: 1000 },
      }),
    ).toBe("job");

    // thinking beats recent answer and asleep
    expect(
      helperMood({
        busy: true,
        hasSteps: false,
        lastStatus: "asleep",
        answeredAgoMs: 500,
        job: { id: "filler", sinceMs: JOB_DURATION_MS },
      }),
    ).toBe("thinking");

    // answering (busy with steps or recent answer) beats asleep
    expect(
      helperMood({
        busy: true,
        hasSteps: true,
        lastStatus: "asleep",
        answeredAgoMs: null,
        job: null,
      }),
    ).toBe("answering");
    expect(
      helperMood({
        busy: false,
        hasSteps: false,
        lastStatus: "asleep",
        answeredAgoMs: 1200,
        job: null,
      }),
    ).toBe("answering");

    // asleep beats idle when higher-priority states are inactive or expired
    expect(
      helperMood({
        busy: false,
        hasSteps: false,
        lastStatus: "asleep",
        answeredAgoMs: ANSWER_LINGER_MS,
        job: { id: "capper", sinceMs: JOB_DURATION_MS },
      }),
    ).toBe("asleep");
  });
});

describe("helperMoodAt", () => {
  it("resolves mood transitions across wall-clock timestamps", () => {
    expect(helperMoodAt({ info: INITIAL_HELPER_INFO, job: null }, 1000)).toBe(
      "idle",
    );

    const withJob = {
      info: {
        busy: false,
        hasSteps: false,
        lastStatus: "done" as const,
        answeredAt: 10_000,
      },
      job: { id: "inspection" as const, at: 11_000 },
    };
    expect(helperMoodAt(withJob, 12_000)).toBe("job");
    expect(helperMoodAt(withJob, 11_000 + JOB_DURATION_MS - 1)).toBe("job");
    expect(helperMoodAt(withJob, 11_000 + JOB_DURATION_MS)).toBe("idle");

    const answered = {
      info: {
        busy: false,
        hasSteps: true,
        lastStatus: "done" as const,
        answeredAt: 20_000,
      },
      job: null,
    };
    expect(helperMoodAt(answered, 20_000)).toBe("answering");
    expect(helperMoodAt(answered, 20_000 + ANSWER_LINGER_MS - 1)).toBe(
      "answering",
    );
    expect(helperMoodAt(answered, 20_000 + ANSWER_LINGER_MS)).toBe("idle");

    const asleep = {
      info: {
        busy: false,
        hasSteps: false,
        lastStatus: "asleep" as const,
        answeredAt: null,
      },
      job: null,
    };
    expect(helperMoodAt(asleep, 999_999)).toBe("asleep");
  });
});

describe("helperHoverText", () => {
  it("returns the approved plain text for each mood without em dashes", () => {
    const expected: Record<HelperMood, string> = {
      idle: "Ask it about the line below",
      thinking: "Reading the line",
      answering: "Answering your question",
      asleep: "Asleep. The AI is resting.",
      job: "Showing the job",
    };
    for (const [mood, text] of Object.entries(expected) as [
      HelperMood,
      string,
    ][]) {
      expect(helperHoverText(mood)).toBe(text);
      expect(helperHoverText(mood)).not.toContain("\u2014");
    }
  });
});
