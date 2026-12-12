import { describe, expect, it } from "vitest";
import {
  BOX_BUFFER_CAPACITY,
  BUFFER_CAPACITY,
  PALLET_CAPACITY,
  PALLET_SWAP_TICKS,
  STATION_IDS,
  createFactory,
  injectFault,
  repairStation,
  setLineSpeed,
  stepFactory,
  type FactoryState,
} from "../factory/factory";
import { runTool } from "../factory/tools";
import { createRng } from "../lab/rng";
import {
  fromSnapshot,
  parseSnapshot,
  toSnapshot,
  type Snapshot,
} from "./snapshot";

function makeScriptedLine(): FactoryState {
  const rng = createRng(42);
  let state = createFactory(rng);
  state = injectFault(state, "filler", "bearing");
  state = injectFault(state, "packer", "overheating");
  state = injectFault(state, "capper", "jam");
  for (let t = 0; t < 50; t++) state = stepFactory(state, rng);
  state = setLineSpeed(state, 80);
  for (let t = 0; t < 50; t++) state = stepFactory(state, rng);
  state = repairStation(state, "capper").state;
  for (let t = 0; t < 20; t++) state = stepFactory(state, rng);
  return state;
}

function makeBusyLine(): FactoryState {
  const rng = createRng(7);
  let state = createFactory(rng);
  state = injectFault(state, "filler", "overheating");
  state = injectFault(state, "capper", "jam");
  state = injectFault(state, "inspection", "bearing");
  state = injectFault(state, "packer", "overheating");
  state = injectFault(state, "palletizer", "bearing");
  for (let t = 0; t < 200; t++) state = stepFactory(state, rng);
  return state;
}

function validRawSnapshot(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(toSnapshot(makeScriptedLine()))) as Record<
    string,
    unknown
  >;
}

describe("snapshot round trip", () => {
  it("preserves every read tool result across toSnapshot, JSON, parseSnapshot, and fromSnapshot", () => {
    const state = makeScriptedLine();
    expect(state.tick).toBe(120);

    const snap = toSnapshot(state);
    expect(Object.keys(snap).sort()).toEqual([
      "buffers",
      "counters",
      "events",
      "palletBoxes",
      "palletSwapTicksLeft",
      "palletsShipped",
      "speed",
      "stations",
      "tick",
    ]);
    for (const st of snap.stations) {
      expect(Object.keys(st).sort()).toEqual([
        "fault",
        "flow",
        "id",
        "reading",
        "repairTicksLeft",
        "score",
        "status",
        "stopReason",
        "z",
      ]);
    }

    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.snapshot).toEqual(snap);

    const rebuilt = fromSnapshot(parsed.snapshot);
    expect(runTool(rebuilt, "getLineStatus", {}).result).toEqual(
      runTool(state, "getLineStatus", {}).result,
    );

    for (const id of STATION_IDS) {
      expect(runTool(rebuilt, "getStation", { id }).result).toEqual(
        runTool(state, "getStation", { id }).result,
      );
      const rebuiltAlarm = runTool(rebuilt, "explainAlarm", { id }).result;
      const origAlarm = runTool(state, "explainAlarm", { id }).result;
      expect(rebuiltAlarm).toEqual(origAlarm);
      if (rebuiltAlarm.ok) {
        expect(rebuiltAlarm.data.explanation).toContain("5 readings");
        expect(rebuiltAlarm.data.explanation).not.toContain("1 readings");
      }
    }
  });

  it("preserves pallet status and pallet_shipped events across round trip under 4096 bytes", () => {
    const rng = createRng(42);
    let state = createFactory(rng);
    for (let t = 0; t < 600 && state.palletsShipped === 0; t++) {
      state = stepFactory(state, rng);
    }
    expect(state.palletsShipped).toBe(1);
    while (state.palletSwapTicksLeft === 0) state = stepFactory(state, rng);

    const json = JSON.stringify(toSnapshot(state));
    expect(Buffer.byteLength(json, "utf8")).toBeLessThan(4096);
    const parsed = parseSnapshot(JSON.parse(json));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const rebuilt = fromSnapshot(parsed.snapshot);
    expect(runTool(rebuilt, "getLineStatus", {}).result).toEqual(
      runTool(state, "getLineStatus", {}).result,
    );
  });

  it("keeps JSON.stringify(toSnapshot(state)) under 4096 bytes for a busy line", () => {
    const state = makeBusyLine();
    const json = JSON.stringify(toSnapshot(state));
    const bytes = Buffer.byteLength(json, "utf8");
    expect(bytes).toBeLessThan(4096);
    const parsed = parseSnapshot(JSON.parse(json));
    expect(parsed.ok).toBe(true);
  });
});

describe("parseSnapshot validation", () => {
  it("rejects tampered and malformed snapshots", () => {
    const base = validRawSnapshot();
    const stations = base.stations as Array<Record<string, unknown>>;
    const events = base.events as Array<Record<string, unknown>>;

    const withStationPatch = (
      index: number,
      patch: Record<string, unknown>,
    ): Record<string, unknown> => ({
      ...base,
      stations: stations.map((st, i) =>
        i === index ? { ...st, ...patch } : st,
      ),
    });

    const cases: Array<[string, unknown]> = [
      ["non-object", "snapshot"],
      ["null", null],
      ["array", []],
      ["four stations", { ...base, stations: stations.slice(0, 4) }],
      [
        "wrong station order",
        {
          ...base,
          stations: [stations[1], stations[0], ...stations.slice(2)],
        },
      ],
      ["unknown flow", withStationPatch(0, { flow: "idle" })],
      ["unknown status", withStationPatch(0, { status: "broken" })],
      ["unknown stopReason", withStationPatch(0, { stopReason: "power" })],
      [
        "unknown fault kind",
        withStationPatch(0, { fault: { kind: "leak", age: 1 } }),
      ],
      [
        "z of 1e308",
        withStationPatch(0, {
          z: { temperature: 1e308, vibration: 0, current: 0 },
        }),
      ],
      [
        "z over 50",
        withStationPatch(0, {
          z: { temperature: -51, vibration: 0, current: 0 },
        }),
      ],
      [
        "NaN reading",
        withStationPatch(0, {
          reading: { temperature: Number.NaN, vibration: 0.8, current: 4.5 },
        }),
      ],
      [
        "reading over 10x nominal",
        withStationPatch(0, {
          reading: { temperature: 441, vibration: 1.6, current: 11.5 },
        }),
      ],
      [
        "negative reading",
        withStationPatch(0, {
          reading: { temperature: -1, vibration: 0.8, current: 4.5 },
        }),
      ],
      [
        "11th event",
        {
          ...base,
          events: [
            ...events,
            ...Array.from({ length: 11 - events.length }, (_, i) => ({
              tick: i,
              stationId: null,
              kind: "speed_changed",
              message: "Speed ok",
            })),
          ].slice(0, 11),
        },
      ],
      [
        "201-char event message",
        {
          ...base,
          events: [
            {
              tick: 1,
              stationId: "capper",
              kind: "fault_injected",
              message: "x".repeat(201),
            },
          ],
        },
      ],
      [
        "unknown event kind",
        {
          ...base,
          events: [
            { tick: 1, stationId: "capper", kind: "boom", message: "hi" },
          ],
        },
      ],
      ["unknown top-level key", { ...base, extra: 1 }],
      [
        "__proto__ top-level key",
        JSON.parse(JSON.stringify(base).replace("{", '{"__proto__":1,')),
      ],
      ["unknown station key", withStationPatch(0, { name: "Filler" })],
      [
        "unknown event key",
        {
          ...base,
          events: [
            {
              tick: 1,
              stationId: null,
              kind: "speed_changed",
              message: "ok",
              extra: true,
            },
          ],
        },
      ],
      ["negative tick", { ...base, tick: -1 }],
      ["non-integer tick", { ...base, tick: 1.5 }],
      ["speed below 50", { ...base, speed: 49 }],
      ["speed above 120", { ...base, speed: 121 }],
      [
        "negative counter",
        { ...base, counters: { packed: -1, rejected: 0, packedLastMinute: 0 } },
      ],
      [
        "buffer over capacity",
        { ...base, buffers: [BUFFER_CAPACITY + 1, 0, 0, 0] },
      ],
      [
        "box buffer over capacity",
        { ...base, buffers: [0, 0, 0, BOX_BUFFER_CAPACITY + 1] },
      ],
      ["palletBoxes 6", { ...base, palletBoxes: PALLET_CAPACITY + 1 }],
      ["negative palletBoxes", { ...base, palletBoxes: -1 }],
      ["negative palletsShipped", { ...base, palletsShipped: -1 }],
      ["negative palletSwapTicksLeft", { ...base, palletSwapTicksLeft: -1 }],
      [
        "palletSwapTicksLeft over max",
        { ...base, palletSwapTicksLeft: PALLET_SWAP_TICKS + 1 },
      ],
    ];

    for (const [label, tampered] of cases) {
      const res = parseSnapshot(tampered);
      expect(res.ok, label).toBe(false);
      if (!res.ok) {
        expect(res.error.length, label).toBeGreaterThan(3);
      }
    }

    const okSnap: Snapshot = toSnapshot(makeScriptedLine());
    expect(parseSnapshot(okSnap).ok).toBe(true);
  });
});
