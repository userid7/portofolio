import { describe, expect, it } from "vitest";
import {
  createFactory,
  getStationById,
  injectFault,
  repairStation,
  stepFactory,
  type FactoryState,
} from "../factory/factory";
import { createRng } from "../lab/rng";
import {
  OFFLINE_LABEL,
  SUGGESTED,
  offlineAnswer,
  suggestionsFor,
  wakeTime,
} from "./offline";

function wordCount(text: string): number {
  return text.trim().split(/\s+/).length;
}

function makeJamAndDriftLine(): FactoryState {
  const rng = createRng(42);
  let state = createFactory(rng);
  state = injectFault(state, "filler", "bearing");
  for (let t = 0; t < 16; t++) state = stepFactory(state, rng);
  state = injectFault(state, "capper", "jam");
  for (let t = 0; t < 2; t++) state = stepFactory(state, rng);
  return state;
}

describe("offlineAnswer", () => {
  it("exposes expected offline label and suggested prompts", () => {
    expect(OFFLINE_LABEL).toBe("Offline answer: the AI is resting.");
    expect(SUGGESTED).toEqual([
      "Why did the line stop?",
      "Which station is closest to failing?",
      "Slow the line to 80%",
    ]);
  });

  it("answers every suggested question under 80 words without em dashes on a jammed and drifting line", () => {
    const state = makeJamAndDriftLine();
    for (const q of SUGGESTED) {
      const answer = offlineAnswer(q, state);
      expect(answer, q).not.toBeNull();
      if (answer === null) continue;
      expect(wordCount(answer), q).toBeLessThan(80);
      expect(answer, q).not.toContain("\u2014");
    }

    const why = offlineAnswer("Why did the line stop?", state);
    expect(why).toContain("Capper");
    expect(why).toContain("jam");

    const closest = offlineAnswer(
      "Which station is closest to failing?",
      state,
    );
    expect(closest).toMatch(/Capper|Filler/);
    expect(closest).toContain("on the unusual scale");

    const slow = offlineAnswer("Slow the line to 80%", state);
    expect(slow).toContain("Controls");
    expect(slow?.toLowerCase()).toContain("speed");
    expect(slow?.toLowerCase()).toContain("slider");
  });

  it("handles repair, tripped, running-with-warning, and healthy line states", () => {
    const rng = createRng(42);
    const healthy = createFactory(rng);
    const healthyAnswer = offlineAnswer("Why did the line stop?", healthy);
    expect(healthyAnswer).toContain("running");

    let warning = injectFault(
      createFactory(createRng(42)),
      "filler",
      "bearing",
    );
    // Step until the warning shows, so the test does not depend on the fault rate.
    for (
      let t = 0;
      t < 400 && getStationById(warning, "filler")?.status === "healthy";
      t++
    )
      warning = stepFactory(warning, rng);
    const warnAnswer = offlineAnswer("Why did the line stop?", warning);
    expect(warnAnswer).toContain("running");
    expect(warnAnswer).toContain("Filler");
    expect(warnAnswer).toMatch(/warning|fault/);

    const repairing = repairStation(warning, "filler").state;
    const repairAnswer = offlineAnswer("Why did the line stop?", repairing);
    expect(repairAnswer).toContain("Filler");
    expect(repairAnswer).toContain("repair");

    let tripped = injectFault(
      createFactory(createRng(42)),
      "packer",
      "overheating",
    );
    const tripRng = createRng(42);
    for (
      let t = 0;
      t < 400 && getStationById(tripped, "packer")?.stopReason !== "tripped";
      t++
    )
      tripped = stepFactory(tripped, tripRng);
    const tripAnswer = offlineAnswer("Why did the line stop?", tripped);
    expect(tripAnswer).toContain("Case packer");
    expect(tripAnswer).toContain("stopped itself for safety");

    const palletizerJam = injectFault(healthy, "palletizer", "jam");
    const palAnswer = offlineAnswer("Why did the line stop?", palletizerJam);
    expect(palAnswer).toContain("Robot palletizer");
    expect(palAnswer).toContain("jam");
  });

  it("returns null for free text and non-exact matches", () => {
    const state = createFactory(createRng(42));
    expect(offlineAnswer("What is wrong with the filler?", state)).toBeNull();
    expect(offlineAnswer("why did the line stop?", state)).toBeNull();
    expect(offlineAnswer("", state)).toBeNull();
  });
});

describe("wakeTime", () => {
  it("computes the next UTC midnight for daily_limit", () => {
    expect(
      wakeTime(
        "daily_limit",
        new Date("2026-05-10T14:23:45.678Z"),
      ).toISOString(),
    ).toBe("2026-05-11T00:00:00.000Z");

    expect(
      wakeTime(
        "daily_limit",
        new Date("2026-12-31T23:59:59.000Z"),
      ).toISOString(),
    ).toBe("2027-01-01T00:00:00.000Z");
  });

  it("computes the next Pacific midnight for quota in PST, PDT, and around midnight/DST", () => {
    // Winter (PST, UTC-8): 12:00 PST -> next 00:00 PST = 08:00 UTC next day
    expect(
      wakeTime("quota", new Date("2026-01-15T20:00:00.500Z")).toISOString(),
    ).toBe("2026-01-16T08:00:00.000Z");

    // Summer (PDT, UTC-7): 13:00 PDT -> next 00:00 PDT = 07:00 UTC next day
    expect(
      wakeTime("quota", new Date("2026-07-15T20:00:00.000Z")).toISOString(),
    ).toBe("2026-07-16T07:00:00.000Z");

    // Just after midnight Pacific in PST (00:01 PST)
    expect(
      wakeTime("quota", new Date("2026-01-15T08:01:00.000Z")).toISOString(),
    ).toBe("2026-01-16T08:00:00.000Z");

    // Just after midnight Pacific in PDT (00:01 PDT)
    expect(
      wakeTime("quota", new Date("2026-07-15T07:01:00.000Z")).toISOString(),
    ).toBe("2026-07-16T07:00:00.000Z");

    // Just before midnight Pacific in PST (23:59 PST on Jan 14 -> 00:00 PST on Jan 15)
    expect(
      wakeTime("quota", new Date("2026-01-15T07:59:00.000Z")).toISOString(),
    ).toBe("2026-01-15T08:00:00.000Z");

    // DST spring forward day (2026-03-08 01:00 PST -> 2026-03-09 00:00 PDT = 07:00Z)
    expect(
      wakeTime("quota", new Date("2026-03-08T09:00:00.000Z")).toISOString(),
    ).toBe("2026-03-09T07:00:00.000Z");

    // DST fall back day (2026-11-01 01:00 PDT -> 2026-11-02 00:00 PST = 08:00Z)
    expect(
      wakeTime("quota", new Date("2026-11-01T08:00:00.000Z")).toISOString(),
    ).toBe("2026-11-02T08:00:00.000Z");
  });
});

describe("suggestionsFor", () => {
  it("asks general questions on a healthy line", () => {
    expect(suggestionsFor(createFactory(createRng(1)))).toEqual([
      SUGGESTED[1],
      SUGGESTED[2],
    ]);
  });

  it("names the stopped station and answers its questions offline", () => {
    const s = injectFault(createFactory(createRng(1)), "capper", "jam");
    const [why, fix] = suggestionsFor(s);
    expect(why).toBe("Why did the Capper stop?");
    expect(fix).toBe("Fix the Capper");
    expect(offlineAnswer(why!, s)).toBe("Capper is stopped by a jam.");
    expect(offlineAnswer(fix!, s)).toContain("Capper");
  });

  it("asks about the drifting station when nothing is stopped", () => {
    const rng = createRng(42);
    let s = injectFault(createFactory(rng), "filler", "bearing");
    for (let t = 0; t < 200 && s.stations[0]?.status === "healthy"; t++)
      s = stepFactory(s, rng);
    const [risk] = suggestionsFor(s);
    expect(risk).toBe("Is the Filler about to fail?");
    expect(offlineAnswer(risk!, s)).toContain("Filler");
  });
});
