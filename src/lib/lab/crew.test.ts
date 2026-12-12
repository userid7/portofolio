import { describe, expect, it } from "vitest";
import {
  REPAIR_TICKS,
  TICK_SECONDS,
  createFactory,
  injectFault,
  repairStation,
  stepFactory,
  type FactoryState,
  type StationId,
  type StationState,
} from "../factory/factory";
import {
  ARRIVE_EPS,
  REPAIR_DURATION,
  REPAIR_SPOTS,
  repairPhase,
  stepToward,
  workerGoal,
  workerHoverText,
} from "./crew";
import { createRng } from "./rng";

function patchStation(
  state: FactoryState,
  id: StationId,
  patch: Partial<StationState>,
): FactoryState {
  return {
    ...state,
    stations: state.stations.map((st) =>
      st.spec.id === id ? { ...st, ...patch } : st,
    ),
  };
}

describe("workerGoal", () => {
  it("returns patrol on a fresh healthy factory", () => {
    const state = createFactory(createRng(42));
    expect(workerGoal(state)).toEqual({ kind: "patrol" });
  });

  it("returns warning with the drifting station index", () => {
    const rng = createRng(42);
    let state = injectFault(createFactory(rng), "filler", "bearing");
    for (let t = 0; t < 30; t++) {
      state = stepFactory(state, rng);
      if (state.stations[0]?.status === "drifting") break;
    }
    expect(state.stations[0]?.status).toBe("drifting");
    expect(workerGoal(state)).toEqual({ kind: "warning", index: 0 });
  });

  it("returns fault for a jammed or faulty station and prefers fault over warning", () => {
    let state = createFactory(createRng(42));
    state = patchStation(state, "filler", { status: "drifting" });
    state = injectFault(state, "capper", "jam");
    expect(workerGoal(state)).toEqual({ kind: "fault", index: 1 });

    const faultyOnly = patchStation(
      createFactory(createRng(42)),
      "palletizer",
      {
        status: "faulty",
      },
    );
    expect(workerGoal(faultyOnly)).toEqual({ kind: "fault", index: 4 });
  });

  it("returns repair with elapsed growing by TICK_SECONDS per step", () => {
    const rng = createRng(42);
    let state = injectFault(createFactory(rng), "capper", "jam");
    const repair = repairStation(state, "capper");
    expect(repair.started).toBe(true);
    state = repair.state;

    expect(workerGoal(state)).toEqual({
      kind: "repair",
      index: 1,
      elapsed: 0,
    });

    for (let tick = 1; tick < REPAIR_TICKS; tick++) {
      state = stepFactory(state, rng);
      expect(workerGoal(state)).toEqual({
        kind: "repair",
        index: 1,
        elapsed: tick * TICK_SECONDS,
      });
    }

    state = stepFactory(state, rng);
    expect(state.stations[1]?.stopReason).toBeNull();
    expect(workerGoal(state).kind).not.toBe("repair");
    for (let t = 0; t < 10; t++) state = stepFactory(state, rng);
    expect(workerGoal(state)).toEqual({ kind: "patrol" });

    const clampedLow = patchStation(state, "filler", {
      stopReason: "repair",
      flow: "stopped",
      repairTicksLeft: REPAIR_TICKS + 10,
    });
    expect(workerGoal(clampedLow)).toEqual({
      kind: "repair",
      index: 0,
      elapsed: 0,
    });

    const clampedHigh = patchStation(state, "filler", {
      stopReason: "repair",
      flow: "stopped",
      repairTicksLeft: -5,
    });
    expect(workerGoal(clampedHigh)).toEqual({
      kind: "repair",
      index: 0,
      elapsed: REPAIR_DURATION,
    });
  });

  it("returns panic when three or more stations are down unless one is under repair", () => {
    let state = createFactory(createRng(42));
    state = injectFault(state, "filler", "jam");
    state = injectFault(state, "capper", "jam");
    expect(workerGoal(state)).toEqual({ kind: "fault", index: 0 });

    state = injectFault(state, "packer", "jam");
    expect(workerGoal(state)).toEqual({ kind: "panic" });

    const repaired = repairStation(state, "capper").state;
    expect(workerGoal(repaired)).toEqual({
      kind: "repair",
      index: 1,
      elapsed: 0,
    });
  });
});

describe("workerHoverText", () => {
  it("formats one plain line without em dashes for every workerGoal kind", () => {
    const base = createFactory(createRng(42));
    expect(workerHoverText(base)).toBe("Walking the line");

    const warnState = patchStation(base, "filler", { status: "drifting" });
    expect(workerHoverText(warnState)).toBe("Checking the Filler");

    const faultState = injectFault(base, "capper", "jam");
    expect(workerHoverText(faultState)).toBe("Hurrying to the Capper");

    const panicThree = injectFault(
      injectFault(injectFault(base, "filler", "jam"), "capper", "jam"),
      "palletizer",
      "jam",
    );
    expect(workerHoverText(panicThree)).toBe("Panicking: 3 machines are down");

    const panicFour = injectFault(panicThree, "packer", "jam");
    expect(workerHoverText(panicFour)).toBe("Panicking: 4 machines are down");

    const repairStart = repairStation(faultState, "capper").state;
    expect(workerHoverText(repairStart)).toBe(
      "Repairing the Capper, 8 s to go",
    );

    const repairMid = patchStation(repairStart, "capper", {
      repairTicksLeft: 10,
    });
    expect(workerHoverText(repairMid)).toBe("Repairing the Capper, 3 s to go");

    const repairPal = repairStation(
      injectFault(base, "palletizer", "jam"),
      "palletizer",
    ).state;
    expect(workerHoverText(repairPal)).toBe(
      "Repairing the Robot palletizer, 8 s to go",
    );

    for (const s of [
      base,
      warnState,
      faultState,
      panicThree,
      repairStart,
      repairMid,
      repairPal,
    ]) {
      expect(workerHoverText(s)).not.toContain("\u2014");
    }
  });
});

describe("repairPhase", () => {
  it("transitions cleanly across all schedule boundaries and clamps extremes", () => {
    expect(repairPhase(-1)).toEqual({
      phase: "hammer",
      spot: REPAIR_SPOTS.A,
      localTime: 0,
    });
    expect(repairPhase(0)).toEqual({
      phase: "hammer",
      spot: REPAIR_SPOTS.A,
      localTime: 0,
    });

    const moveACStart = repairPhase(2);
    expect(moveACStart.phase).toBe("move");
    if (moveACStart.phase === "move") {
      expect(moveACStart.from).toBe(REPAIR_SPOTS.A);
      expect(moveACStart.to).toBe(REPAIR_SPOTS.C);
      expect(moveACStart.progress).toBeCloseTo(0, 10);
    }

    const moveACMid = repairPhase(2.3);
    expect(moveACMid.phase).toBe("move");
    if (moveACMid.phase === "move") {
      expect(moveACMid.progress).toBeCloseTo(0.5, 10);
    }

    const tapStart = repairPhase(2.6);
    expect(tapStart.phase).toBe("tap");
    if (tapStart.phase === "tap") {
      expect(tapStart.spot).toBe(REPAIR_SPOTS.C);
      expect(tapStart.localTime).toBeCloseTo(0, 10);
    }

    const sweatStart = repairPhase(4.2);
    expect(sweatStart.phase).toBe("sweat");
    if (sweatStart.phase === "sweat") {
      expect(sweatStart.spot).toBe(REPAIR_SPOTS.C);
      expect(sweatStart.localTime).toBeCloseTo(0, 10);
    }

    const moveCBStart = repairPhase(5.4);
    expect(moveCBStart.phase).toBe("move");
    if (moveCBStart.phase === "move") {
      expect(moveCBStart.from).toBe(REPAIR_SPOTS.C);
      expect(moveCBStart.to).toBe(REPAIR_SPOTS.B);
      expect(moveCBStart.progress).toBeCloseTo(0, 10);
    }

    const moveCBMid = repairPhase(5.7);
    expect(moveCBMid.phase).toBe("move");
    if (moveCBMid.phase === "move") {
      expect(moveCBMid.progress).toBeCloseTo(0.5, 10);
    }

    const lowStart = repairPhase(6);
    expect(lowStart.phase).toBe("low");
    if (lowStart.phase === "low") {
      expect(lowStart.spot).toBe(REPAIR_SPOTS.B);
      expect(lowStart.localTime).toBeCloseTo(0, 10);
    }

    const lowEnd = repairPhase(8);
    expect(lowEnd.phase).toBe("low");
    if (lowEnd.phase === "low") {
      expect(lowEnd.spot).toBe(REPAIR_SPOTS.B);
      expect(lowEnd.localTime).toBeCloseTo(2, 10);
    }

    const clamped = repairPhase(10);
    expect(clamped).toEqual(lowEnd);

    expect(REPAIR_SPOTS.A.dx).toBe(-0.5);
    expect(REPAIR_SPOTS.A.z).toBe(0.95);
    expect(REPAIR_SPOTS.A.faceX).toBeGreaterThan(0);
    expect(REPAIR_SPOTS.C.dx).toBe(0.6);
    expect(REPAIR_SPOTS.C.z).toBe(0.95);
    expect(REPAIR_SPOTS.C.faceX).toBeLessThan(0);
    expect(REPAIR_SPOTS.B.dx).toBe(0);
    expect(REPAIR_SPOTS.B.z).toBe(0.8);
    expect(REPAIR_SPOTS.B.faceX).toBe(0);
  });
});

describe("stepToward", () => {
  it("moves at most speed * dt and points facing along the move", () => {
    const res = stepToward({ x: 0, z: 0 }, { x: 3, z: 4 }, 2, 0.5);
    expect(res.arrived).toBe(false);
    expect(Math.hypot(res.x, res.z)).toBeCloseTo(1, 10);
    expect(res.x).toBeCloseTo(0.6, 10);
    expect(res.z).toBeCloseTo(0.8, 10);
    expect(res.facing).toBeCloseTo(Math.atan2(3, 4), 10);

    const neg = stepToward({ x: 2, z: 1 }, { x: -2, z: 1 }, 1, 1);
    expect(neg.arrived).toBe(false);
    expect(neg.x).toBeCloseTo(1, 10);
    expect(neg.z).toBeCloseTo(1, 10);
    expect(neg.facing).toBeCloseTo(-Math.PI / 2, 10);
  });

  it("stops exactly on target when reaching it or already within 0.02", () => {
    const overshoot = stepToward({ x: 0, z: 0 }, { x: 0.4, z: 0.3 }, 2, 1);
    expect(overshoot).toEqual({
      x: 0.4,
      z: 0.3,
      facing: Math.atan2(0.4, 0.3),
      arrived: true,
    });

    const withinEps = stepToward(
      { x: 1, z: 1 },
      { x: 1 + ARRIVE_EPS * 0.5, z: 1 },
      1,
      0.001,
    );
    expect(withinEps).toEqual({
      x: 1 + ARRIVE_EPS * 0.5,
      z: 1,
      facing: Math.PI / 2,
      arrived: true,
    });

    const atTarget = stepToward(
      { x: 1.5, z: 1.25 },
      { x: 1.5, z: 1.25 },
      2,
      0.1,
    );
    expect(atTarget).toEqual({
      x: 1.5,
      z: 1.25,
      facing: 0,
      arrived: true,
    });
  });
});
