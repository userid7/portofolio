import { describe, expect, it } from "vitest";
import { THRESHOLDS, WINDOW } from "../lab/detector";
import { createRng } from "../lab/rng";
import {
  createFactory,
  FAULT_SPEC,
  STATIONS,
  stepFactory,
  TICK_SECONDS,
  type FactoryState,
} from "./factory";
import { runTool, TOOLS, type ToolName } from "./tools";

const WARMUP_TICKS = STATIONS.reduce(
  (sum, s) => sum + Math.ceil(s.cycleSeconds / TICK_SECONDS),
  0,
);

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function makeWarmedFactory(seed = 42, ticks = WARMUP_TICKS): FactoryState {
  const rng = createRng(seed);
  let state = createFactory(rng);
  for (let t = 0; t < ticks; t++) state = stepFactory(state, rng);
  return state;
}

describe("TOOLS JSON schemas", () => {
  it("exposes all 6 tools with valid JSON Schema parameter objects", () => {
    const names = TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(6);
    expect(names).toEqual([
      "getLineStatus",
      "getStation",
      "injectFault",
      "repairStation",
      "setLineSpeed",
      "explainAlarm",
    ]);

    for (const tool of TOOLS) {
      expect(tool.description.length).toBeGreaterThan(5);
      expect(tool.parameters.type).toBe("object");
      expect(tool.parameters.additionalProperties).toBe(false);
      expect(Array.isArray(tool.parameters.required)).toBe(true);
      for (const req of tool.parameters.required) {
        expect(Object.hasOwn(tool.parameters.properties, req)).toBe(true);
      }
    }
  });
});

describe("read-only tools", () => {
  it("getLineStatus returns same state reference and 1-decimal rounded scores", () => {
    const state = makeWarmedFactory();
    const res = runTool(state, "getLineStatus", {});
    expect(res.state).toBe(state);
    expect(res.result.ok).toBe(true);
    if (!res.result.ok) return;

    const stations = res.result.data.stations as Array<Record<string, unknown>>;
    expect(stations).toHaveLength(5);
    for (const st of stations) {
      expect(typeof st.id).toBe("string");
      expect(typeof st.name).toBe("string");
      expect(typeof st.flow).toBe("string");
      expect(typeof st.status).toBe("string");
      expect(typeof st.score).toBe("number");
      const score = st.score as number;
      expect(Number(score.toFixed(1))).toBe(score);
    }
    expect(res.result.data.packed).toBe(state.packed);
    expect(res.result.data.rejected).toBe(state.rejected);
    expect(res.result.data.packedLastMinute).toBe(state.packedLastMinute);
    expect(res.result.data.palletBoxes).toBe(state.palletBoxes);
    expect(res.result.data.palletsShipped).toBe(state.palletsShipped);
    expect(res.result.data.palletSwapRunning).toBe(false);
    expect(res.result.data.speedPercent).toBe(100);
  });

  it("getLineStatus reports active pallet swap, stopReason, faultKind, cloned buffers, and the last 5 events", () => {
    const rng = createRng(42);
    let state = makeWarmedFactory(42, 20);
    while (state.palletSwapTicksLeft === 0) state = stepFactory(state, rng);
    for (const percent of [90, 95, 100, 105]) {
      const sped = runTool(state, "setLineSpeed", { percent });
      expect(sped.result.ok).toBe(true);
      state = sped.state;
    }
    state = runTool(state, "injectFault", { id: "capper", kind: "jam" }).state;
    state = runTool(state, "injectFault", {
      id: "filler",
      kind: "bearing",
    }).state;
    for (let t = 0; t < 20; t++) state = stepFactory(state, rng);
    expect(state.events.length).toBeGreaterThan(5);

    const res = runTool(state, "getLineStatus", {});
    expect(res.state).toBe(state);
    expect(res.result.ok).toBe(true);
    if (!res.result.ok) return;

    expect(res.result.data.palletBoxes).toBe(state.palletBoxes);
    expect(res.result.data.palletsShipped).toBe(state.palletsShipped);
    expect(res.result.data.palletSwapRunning).toBe(
      state.palletSwapTicksLeft > 0,
    );

    const stations = res.result.data.stations as Array<Record<string, unknown>>;
    const byId = Object.fromEntries(stations.map((st) => [st.id, st]));
    expect(byId.capper?.stopReason).toBe("jam");
    expect(byId.capper?.faultKind).toBe("jam");
    expect(byId.filler?.faultKind).toBe("bearing");
    expect(byId.palletizer?.stopReason).toBeNull();
    expect(byId.palletizer?.faultKind).toBeNull();

    const buffers = res.result.data.buffers as number[];
    expect(buffers).toHaveLength(4);
    expect(buffers).toEqual(state.buffers);
    expect(buffers).not.toBe(state.buffers);
    expect(buffers[0]).toBeGreaterThan(0);

    const events = res.result.data.events as Array<Record<string, unknown>>;
    expect(events).toHaveLength(5);
    expect(events).toEqual(state.events.slice(-5));
    for (const ev of events) {
      expect(Object.keys(ev).sort()).toEqual([
        "kind",
        "message",
        "stationId",
        "tick",
      ]);
    }
    expect(JSON.parse(JSON.stringify(res.result))).toEqual(res.result);
  });

  it("getStation returns same state reference and cloned station telemetry", () => {
    const state = makeWarmedFactory(42, WARMUP_TICKS + 1);
    const res = runTool(state, "getStation", { id: "capper" });
    expect(res.state).toBe(state);
    expect(res.result.ok).toBe(true);
    if (!res.result.ok) return;

    expect(res.result.data.id).toBe("capper");
    expect(res.result.data.name).toBe("Capper");
    expect(res.result.data.status).toBe("healthy");
    expect(res.result.data.flow).toBe("running");
    expect(res.result.data.stopReason).toBeNull();
    expect(res.result.data.fault).toBeNull();
    expect(res.result.data.reading).toBeDefined();
    expect(res.result.data.z).toBeDefined();
  });

  it("explainAlarm describes healthy and faulted stations clearly without em dashes", () => {
    const healthyState = makeWarmedFactory();
    const healthyRes = runTool(healthyState, "explainAlarm", { id: "filler" });
    expect(healthyRes.state).toBe(healthyState);
    expect(healthyRes.result.ok).toBe(true);
    if (healthyRes.result.ok) {
      const text = healthyRes.result.data.explanation as string;
      expect(text).toContain("Filler");
      expect(text).toMatch(/temperature|vibration|current/);
      expect(text).toContain("within its normal range");
      expect(text).toContain("5 readings");
      expect(text).toContain("running normally");
      expect(text).not.toContain("\u2014");
    }

    const cases = [
      ["capper", "Capper", "bearing", "vibration"],
      ["packer", "Case packer", "overheating", "temperature"],
      ["filler", "Filler", "jam", "current"],
    ] as const;

    for (const [id, name, kind, sensor] of cases) {
      const rng = createRng(42);
      let s = createFactory(rng);
      const inj = runTool(s, "injectFault", { id, kind });
      expect(inj.result.ok).toBe(true);
      s = inj.state;
      const ticks =
        kind === "jam"
          ? WINDOW
          : Math.ceil(
              (THRESHOLDS.drifting * 1.4) /
                (FAULT_SPEC[kind][1] * TICK_SECONDS) +
                WINDOW,
            );
      for (let t = 0; t < ticks; t++) s = stepFactory(s, rng);
      const exp = runTool(s, "explainAlarm", { id });
      expect(exp.state).toBe(s);
      expect(exp.result.ok).toBe(true);
      if (exp.result.ok) {
        const text = exp.result.data.explanation as string;
        expect(text).toContain(name);
        expect(text).toContain(sensor);
        expect(text).toContain("5 readings");
        expect(text).toMatch(/a warning|a fault/);
        expect(text).not.toContain("\u2014");
      }
    }
  });
});

describe("mutating tools", () => {
  it("injectFault, repairStation, and setLineSpeed update state properly", () => {
    let state = makeWarmedFactory();

    const healthyRepair = runTool(state, "repairStation", { id: "capper" });
    expect(healthyRepair.state).toBe(state);
    expect(healthyRepair.result.ok).toBe(true);
    if (healthyRepair.result.ok) {
      expect(healthyRepair.result.data.started).toBe(false);
    }

    const faulted = runTool(state, "injectFault", {
      id: "capper",
      kind: "jam",
    });
    expect(faulted.result.ok).toBe(true);
    state = faulted.state;

    const inspect = runTool(state, "getStation", { id: "capper" });
    expect(inspect.result.ok).toBe(true);
    if (inspect.result.ok) {
      expect(inspect.result.data.stopReason).toBe("jam");
      expect(inspect.result.data.flow).toBe("stopped");
      expect(inspect.result.data.fault).toEqual({ kind: "jam", age: 0 });
    }

    const repaired = runTool(state, "repairStation", { id: "capper" });
    expect(repaired.result.ok).toBe(true);
    expect(repaired.state).not.toBe(state);
    if (repaired.result.ok) {
      expect(repaired.result.data.started).toBe(true);
    }

    const sped = runTool(repaired.state, "setLineSpeed", { percent: 115 });
    expect(sped.result.ok).toBe(true);
    expect(sped.state.speedPercent).toBe(115);
  });

  it("rejects injectFault when a station already has a fault or is being repaired", () => {
    const initial = makeWarmedFactory();
    const faulted = runTool(initial, "injectFault", {
      id: "capper",
      kind: "bearing",
    });
    expect(faulted.result.ok).toBe(true);

    const overwrite = runTool(faulted.state, "injectFault", {
      id: "capper",
      kind: "overheating",
    });
    expect(overwrite.state).toBe(faulted.state);
    expect(overwrite.result).toEqual({
      ok: false,
      error: "Capper already has a fault; repair it first.",
    });

    const repairing = runTool(faulted.state, "repairStation", { id: "capper" });
    expect(repairing.result.ok).toBe(true);

    const duringRepair = runTool(repairing.state, "injectFault", {
      id: "capper",
      kind: "jam",
    });
    expect(duringRepair.state).toBe(repairing.state);
    expect(duringRepair.result).toEqual({
      ok: false,
      error: "Capper is being repaired.",
    });
  });
});

describe("tool validation and immutability", () => {
  it("rejects all invalid inputs with ok false and unchanged state", () => {
    const state = deepFreeze(makeWarmedFactory());
    const invalidCases: Array<[string, unknown]> = [
      ["reboot", {}],
      ["__proto__", {}],
      ["constructor", {}],
      ["toString", {}],
      ["getLineStatus", null],
      ["getLineStatus", undefined],
      ["getLineStatus", []],
      ["getLineStatus", "capper"],
      ["getLineStatus", 123],
      ["getLineStatus", { extra: 1 }],
      ["getLineStatus", JSON.parse('{"toString": 1}')],
      ["getStation", {}],
      ["getStation", { id: "capper", extra: 1 }],
      ["getStation", { id: 123 }],
      ["getStation", { id: "boiler" }],
      ["getStation", { id: "__proto__" }],
      ["getStation", { id: "constructor" }],
      ["getStation", { id: "toString" }],
      ["repairStation", {}],
      ["repairStation", { id: "boiler" }],
      ["explainAlarm", {}],
      ["explainAlarm", { id: true }],
      ["injectFault", { id: "capper" }],
      ["injectFault", { kind: "jam" }],
      ["injectFault", { id: "capper", kind: true }],
      ["injectFault", { id: "capper", kind: "explosion" }],
      ["setLineSpeed", {}],
      ["setLineSpeed", { percent: 80, extra: 1 }],
      ["setLineSpeed", { percent: "100" }],
      ["setLineSpeed", { percent: true }],
      ["setLineSpeed", { percent: NaN }],
      ["setLineSpeed", { percent: Infinity }],
      ["setLineSpeed", { percent: -Infinity }],
      ["setLineSpeed", { percent: 75.5 }],
      ["setLineSpeed", { percent: 49 }],
      ["setLineSpeed", { percent: 121 }],
      ["setLineSpeed", { percent: -10 }],
    ];

    for (const [name, args] of invalidCases) {
      const res = runTool(state, name, args);
      expect(res.state, `${name}(${JSON.stringify(args)})`).toBe(state);
      expect(res.result.ok, `${name}(${JSON.stringify(args)})`).toBe(false);
      if (!res.result.ok) {
        expect(res.result.error.length).toBeGreaterThan(3);
      }
    }
  });

  it("never mutates deep-frozen state across valid tool calls", () => {
    let state = deepFreeze(makeWarmedFactory());
    for (const [name, args] of [
      ["getLineStatus", {}],
      ["getStation", { id: "palletizer" }],
      ["explainAlarm", { id: "palletizer" }],
      ["setLineSpeed", { percent: 90 }],
      ["injectFault", { id: "filler", kind: "bearing" }],
      ["repairStation", { id: "filler" }],
    ] as const) {
      const res = runTool(state, name, args);
      expect(res.result.ok).toBe(true);
      state = deepFreeze(res.state);
    }
  });

  it("returns JSON-safe results for every tool that survive round-tripping", () => {
    let state = makeWarmedFactory();
    const calls: Array<readonly [ToolName, Record<string, unknown>]> = [
      ["getLineStatus", {}],
      ["injectFault", { id: "capper", kind: "bearing" }],
      ["getStation", { id: "capper" }],
      ["explainAlarm", { id: "capper" }],
      ["repairStation", { id: "capper" }],
      ["setLineSpeed", { percent: 110 }],
    ];
    expect(new Set(calls.map(([name]) => name)).size).toBe(TOOLS.length);

    for (const [name, args] of calls) {
      const res = runTool(state, name, args);
      expect(res.result.ok).toBe(true);
      expect(JSON.parse(JSON.stringify(res.result))).toEqual(res.result);
      state = res.state;
    }

    const invalid = runTool(state, "getStation", { id: "unknown" });
    expect(invalid.result.ok).toBe(false);
    expect(JSON.parse(JSON.stringify(invalid.result))).toEqual(invalid.result);
  });
});
