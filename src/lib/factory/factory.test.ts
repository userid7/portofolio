import { describe, expect, it } from "vitest";
import { THRESHOLDS, WINDOW } from "../lab/detector";
import { createRng } from "../lab/rng";
import {
  BOX_BOTTLES,
  BOX_BUFFER_CAPACITY,
  BOX_BUFFER_INDEX,
  BUFFER_CAPACITY,
  createFactory,
  EVENT_CAP,
  FAULT_SPEC,
  getStationById,
  HISTORY,
  injectFault,
  MINUTE_TICKS,
  PALLET_CAPACITY,
  PALLET_SWAP_TICKS,
  REPAIR_TICKS,
  repairStation,
  setLineSpeed,
  STATIONS,
  stepFactory,
  TICK_SECONDS,
  TRIP_TICKS,
  type FactoryState,
  type FaultKind,
  type StationId,
  type StationState,
} from "./factory";

const SEEDS = [1, 7, 42, 2024, 99991];

function cycleTicks(id: StationId): number {
  const spec = STATIONS.find((s) => s.id === id);
  if (!spec) throw new Error(`Missing spec "${id}".`);
  return Math.ceil(spec.cycleSeconds / TICK_SECONDS);
}

function maxDetectTick(kind: FaultKind, threshold: number): number {
  const perTick = FAULT_SPEC[kind][1] * TICK_SECONDS;
  // Expected crossing tick plus margin for 60-sample baseline std variance and 5-sample window noise.
  return Math.ceil((threshold * 1.35) / perTick + (WINDOW - 1) / 2 + 2);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function requireStation(state: FactoryState, id: StationId): StationState {
  const station = getStationById(state, id);
  if (!station) throw new Error(`Missing station "${id}".`);
  return station;
}

function measureFaultProgression(
  seed: number,
  id: StationId,
  kind: FaultKind,
  maxTicks = 60,
): {
  firstNotHealthy: number;
  firstFaulty: number;
  faultyRunStart: number;
  tripTick: number;
  finalState: FactoryState;
} {
  const rng = createRng(seed);
  let state = injectFault(createFactory(rng), id, kind);
  let firstNotHealthy = Infinity;
  let firstFaulty = Infinity;
  let faultyRunStart = Infinity;
  let tripTick = Infinity;

  for (let t = 1; t <= maxTicks; t++) {
    state = stepFactory(state, rng);
    const st = requireStation(state, id);
    if (st.status !== "healthy" && firstNotHealthy === Infinity) {
      firstNotHealthy = t;
    }
    if (st.status === "faulty" && firstFaulty === Infinity) {
      firstFaulty = t;
    }
    if (st.faultyTicks === 1) {
      faultyRunStart = t;
    } else if (st.status !== "faulty") {
      faultyRunStart = Infinity;
    }
    if (st.stopReason === "tripped" && tripTick === Infinity) {
      tripTick = t;
      break;
    }
  }
  return {
    firstNotHealthy,
    firstFaulty,
    faultyRunStart,
    tripTick,
    finalState: state,
  };
}

describe("factory normal running", () => {
  it.each(SEEDS)(
    "stays healthy and never trips over 2000 ticks while packing bottles (seed %i)",
    (seed) => {
      const rng = createRng(seed);
      let state = createFactory(rng);
      let prevPacked = 0;

      for (let t = 0; t < 2000; t++) {
        state = stepFactory(state, rng);
        for (const st of state.stations) {
          expect(st.status, `${st.spec.id} at tick ${t}`).toBe("healthy");
          expect(st.stopReason, `${st.spec.id} at tick ${t}`).toBeNull();
        }
        expect(state.packed).toBeGreaterThanOrEqual(prevPacked);
        prevPacked = state.packed;
      }

      for (const st of state.stations) {
        expect(st.readings).toHaveLength(HISTORY);
        expect(st.scores).toHaveLength(HISTORY);
      }
      const bottleStations = STATIONS.filter((s) => s.id !== "palletizer");
      const bottleneckTicks = Math.max(
        ...bottleStations.map((s) => Math.ceil(s.cycleSeconds / TICK_SECONDS)),
      );
      const pipelineTicks = bottleStations.reduce(
        (sum, s) => sum + Math.ceil(s.cycleSeconds / TICK_SECONDS),
        0,
      );
      expect(state.packed).toBeGreaterThanOrEqual(
        Math.floor(((2000 - pipelineTicks) / bottleneckTicks) * 0.9),
      );
      expect(state.packed).toBeLessThanOrEqual(
        Math.ceil(2000 / bottleneckTicks),
      );
      expect(state.packedLastMinute).toBeGreaterThan(0);
      expect(state.packedLastMinute).toBeLessThanOrEqual(state.packed);
      expect(state.palletsShipped).toBeGreaterThan(0);
    },
  );
});

describe("factory jam and repair flow", () => {
  it("stops capper, blocks filler, starves inspection, and recovers after repair", () => {
    const rng = createRng(42);
    let state = createFactory(rng);
    for (let t = 0; t < 40; t++) state = stepFactory(state, rng);

    const healthyNoop = repairStation(state, "capper");
    expect(healthyNoop.started).toBe(false);
    expect(healthyNoop.state).toBe(state);
    expect(healthyNoop.message).toContain("healthy");

    state = injectFault(state, "capper", "jam");
    expect(requireStation(state, "capper").flow).toBe("stopped");
    expect(requireStation(state, "capper").stopReason).toBe("jam");

    state = stepFactory(state, rng);
    expect(requireStation(state, "capper").flow).toBe("stopped");

    let fillerBlockedTick = Infinity;
    let inspectionStarvedTick = Infinity;
    const maxBlockTicks = (BUFFER_CAPACITY + 2) * cycleTicks("filler");
    for (let t = 2; t <= maxBlockTicks; t++) {
      state = stepFactory(state, rng);
      if (
        requireStation(state, "filler").flow === "blocked" &&
        fillerBlockedTick === Infinity
      ) {
        fillerBlockedTick = t;
      }
      if (
        requireStation(state, "inspection").flow === "starved" &&
        inspectionStarvedTick === Infinity
      ) {
        inspectionStarvedTick = t;
      }
    }

    expect(fillerBlockedTick).toBeLessThanOrEqual(maxBlockTicks);
    expect(inspectionStarvedTick).toBeLessThanOrEqual(maxBlockTicks);
    expect(state.buffers[0]).toBe(BUFFER_CAPACITY);

    const packedBeforeRepair = state.packed;
    const repair = repairStation(state, "capper");
    expect(repair.started).toBe(true);
    expect(REPAIR_TICKS * TICK_SECONDS).toBe(8);
    expect(repair.message).toBe("Started an 8 second repair on Capper.");
    state = repair.state;
    expect(requireStation(state, "capper").flow).toBe("stopped");
    expect(requireStation(state, "capper").stopReason).toBe("repair");

    for (let t = 0; t < REPAIR_TICKS - 1; t++) state = stepFactory(state, rng);
    expect(requireStation(state, "capper").stopReason).toBe("repair");

    state = stepFactory(state, rng);
    expect(requireStation(state, "capper").stopReason).toBeNull();
    expect(requireStation(state, "capper").fault).toBeNull();

    const recoveryTicks =
      (cycleTicks("capper") + cycleTicks("inspection") + cycleTicks("packer")) *
      2;
    for (let t = 0; t < recoveryTicks; t++) state = stepFactory(state, rng);
    const capper = requireStation(state, "capper");
    expect(capper.flow).toBe("running");
    expect(capper.status).toBe("healthy");
    expect(state.packed).toBeGreaterThan(packedBeforeRepair);
  });

  it("keeps state unchanged when injectFault targets a faulted or repairing station", () => {
    const rng = createRng(42);
    let state = createFactory(rng);
    for (let t = 0; t < 20; t++) state = stepFactory(state, rng);

    state = injectFault(state, "capper", "bearing");
    for (let t = 0; t < 5; t++) state = stepFactory(state, rng);
    expect(requireStation(state, "capper").fault?.age).toBe(5);

    expect(injectFault(state, "capper", "overheating")).toBe(state);
    expect(injectFault(state, "capper", "jam")).toBe(state);
    expect(requireStation(state, "capper").fault).toEqual({
      kind: "bearing",
      age: 5,
    });

    const repair = repairStation(state, "capper");
    expect(repair.started).toBe(true);
    const repairing = repair.state;
    expect(injectFault(repairing, "capper", "jam")).toBe(repairing);
    expect(requireStation(repairing, "capper").stopReason).toBe("repair");
    expect(requireStation(repairing, "capper").repairTicksLeft).toBe(
      REPAIR_TICKS,
    );
  });
});

describe("factory progressive faults and protective trips", () => {
  it.each(SEEDS)(
    "detects bearing wear on filler and trips within 3s after faulty (seed %i)",
    (seed) => {
      const maxWarn = maxDetectTick("bearing", THRESHOLDS.drifting);
      const maxFault = maxDetectTick("bearing", THRESHOLDS.faulty);
      const res = measureFaultProgression(
        seed,
        "filler",
        "bearing",
        maxFault + TRIP_TICKS + 10,
      );
      expect(res.firstNotHealthy).toBeLessThanOrEqual(maxWarn);
      expect(res.firstFaulty).toBeLessThanOrEqual(maxFault);
      expect(res.firstNotHealthy).toBeLessThan(res.firstFaulty);
      expect(res.tripTick - res.faultyRunStart).toBe(TRIP_TICKS - 1);
      expect(res.tripTick - res.firstFaulty).toBeLessThanOrEqual(
        TRIP_TICKS + 4,
      );
      const filler = requireStation(res.finalState, "filler");
      expect(filler.stopReason).toBe("tripped");
      expect(filler.flow).toBe("stopped");
    },
  );

  it.each(SEEDS)(
    "detects overheating on packer and trips within 3s after faulty (seed %i)",
    (seed) => {
      const maxWarn = maxDetectTick("overheating", THRESHOLDS.drifting);
      const maxFault = maxDetectTick("overheating", THRESHOLDS.faulty);
      const res = measureFaultProgression(
        seed,
        "packer",
        "overheating",
        maxFault + TRIP_TICKS + 10,
      );
      expect(res.firstNotHealthy).toBeLessThanOrEqual(maxWarn);
      expect(res.firstFaulty).toBeLessThanOrEqual(maxFault);
      expect(res.firstNotHealthy).toBeLessThan(res.firstFaulty);
      expect(res.tripTick - res.faultyRunStart).toBe(TRIP_TICKS - 1);
      expect(res.tripTick - res.firstFaulty).toBeLessThanOrEqual(
        TRIP_TICKS + 4,
      );
      const packer = requireStation(res.finalState, "packer");
      expect(packer.stopReason).toBe("tripped");
      expect(packer.flow).toBe("stopped");
    },
  );
});

describe("factory speed and reject rate", () => {
  it("packs more bottles at 120% speed than at 50% speed over 800 ticks", () => {
    const runAtSpeed = (percent: number) => {
      const rng = createRng(7);
      let state = setLineSpeed(createFactory(rng), percent);
      for (let t = 0; t < 800; t++) state = stepFactory(state, rng);
      return state.packed;
    };
    expect(runAtSpeed(120)).toBeGreaterThan(runAtSpeed(50));
  });

  it("rejects at a higher rate when capper has a bearing fault before trip", () => {
    let faultPacked = 0;
    let faultRejected = 0;
    let healthyPacked = 0;
    let healthyRejected = 0;
    const maxWindowTicks =
      maxDetectTick("bearing", THRESHOLDS.faulty) + TRIP_TICKS + 10;

    for (const seed of SEEDS) {
      const faultRng = createRng(seed);
      let faultState = createFactory(faultRng);
      for (let t = 0; t < 40; t++)
        faultState = stepFactory(faultState, faultRng);
      const baseFaultPacked = faultState.packed;
      const baseFaultRejected = faultState.rejected;
      faultState = injectFault(faultState, "capper", "bearing");

      let windowTicks = 0;
      for (let t = 0; t < maxWindowTicks; t++) {
        const next = stepFactory(faultState, faultRng);
        if (requireStation(next, "capper").stopReason === "tripped") break;
        faultState = next;
        windowTicks++;
      }
      expect(windowTicks).toBeGreaterThan(TRIP_TICKS);
      expect(requireStation(faultState, "capper").stopReason).toBeNull();
      faultPacked += faultState.packed - baseFaultPacked;
      faultRejected += faultState.rejected - baseFaultRejected;

      const healthyRng = createRng(seed);
      let healthyState = createFactory(healthyRng);
      for (let t = 0; t < 40; t++) {
        healthyState = stepFactory(healthyState, healthyRng);
      }
      const baseHealthyPacked = healthyState.packed;
      const baseHealthyRejected = healthyState.rejected;
      for (let t = 0; t < windowTicks; t++) {
        healthyState = stepFactory(healthyState, healthyRng);
      }
      healthyPacked += healthyState.packed - baseHealthyPacked;
      healthyRejected += healthyState.rejected - baseHealthyRejected;
    }

    const faultTotal = faultPacked + faultRejected;
    const healthyTotal = healthyPacked + healthyRejected;
    expect(faultTotal).toBeGreaterThan(0);
    expect(healthyTotal).toBeGreaterThan(0);
    expect(faultRejected).toBeGreaterThan(healthyRejected);
    expect(faultRejected / faultTotal).toBeGreaterThan(
      healthyRejected / healthyTotal,
    );
  });
});

describe("factory events, rolling window, and immutability", () => {
  it("caps events at 50 without em dashes and expires packedLastMinute", () => {
    const rng = createRng(99991);
    let state = createFactory(rng);
    for (let i = 0; i < 60; i++) {
      state = setLineSpeed(state, i % 2 === 0 ? 110 : 90);
    }
    expect(state.events.length).toBe(EVENT_CAP);
    for (const ev of state.events) {
      expect(ev.message).not.toContain("\u2014");
    }

    for (let t = 0; t < 60; t++) state = stepFactory(state, rng);
    expect(state.packedLastMinute).toBeGreaterThan(0);

    state = injectFault(state, "packer", "jam");
    for (let t = 0; t < MINUTE_TICKS; t++) {
      state = stepFactory(state, rng);
    }
    expect(state.packedLastMinute).toBe(0);
  });

  it("matches packedLastMinute to exact packed deltas over the last 240 ticks", () => {
    const rng = createRng(42);
    let state = createFactory(rng);
    const deltas: number[] = [];

    const stepAndCheck = () => {
      const next = stepFactory(state, rng);
      deltas.push(next.packed - state.packed);
      const expected = deltas
        .slice(-MINUTE_TICKS)
        .reduce((sum, delta) => sum + delta, 0);
      expect(next.packedLastMinute).toBe(expected);
      state = next;
    };

    for (let t = 0; t < 280; t++) stepAndCheck();
    expect(state.packedLastMinute).toBeGreaterThan(0);
    expect(state.packed).toBeGreaterThan(state.packedLastMinute);

    state = setLineSpeed(state, 50);
    for (let t = 0; t < MINUTE_TICKS; t++) stepAndCheck();
  });

  it("never mutates frozen input state across stepFactory and mutators", () => {
    const rng = createRng(42);
    let state = deepFreeze(createFactory(rng));
    state = deepFreeze(stepFactory(state, rng));
    state = deepFreeze(setLineSpeed(state, 115));
    state = deepFreeze(injectFault(state, "capper", "bearing"));
    for (let t = 0; t < 15; t++) state = deepFreeze(stepFactory(state, rng));
    const repaired = repairStation(state, "capper");
    expect(repaired.started).toBe(true);
    deepFreeze(repaired.state);
    const next = stepFactory(repaired.state, rng);
    expect(next.tick).toBe(state.tick + 1);
  });
});

describe("boxes, palletizer, and forklift swap", () => {
  it("closes a box every 6 packed bottles and blocks packer when the box buffer holds 3", () => {
    const rng = createRng(42);
    let state = injectFault(createFactory(rng), "palletizer", "jam");
    const boxBufferAtPacked = new Map<number, number>();

    for (
      let t = 0;
      t < 400 && requireStation(state, "packer").flow !== "blocked";
      t++
    ) {
      state = stepFactory(state, rng);
      if (!boxBufferAtPacked.has(state.packed)) {
        boxBufferAtPacked.set(
          state.packed,
          state.buffers[BOX_BUFFER_INDEX] ?? -1,
        );
      }
    }

    expect(BOX_BOTTLES).toBe(6);
    expect(BOX_BUFFER_CAPACITY).toBe(3);
    expect(boxBufferAtPacked.get(5)).toBe(0);
    expect(boxBufferAtPacked.get(6)).toBe(1);
    expect(boxBufferAtPacked.get(11)).toBe(1);
    expect(boxBufferAtPacked.get(12)).toBe(2);
    expect(boxBufferAtPacked.get(17)).toBe(2);
    expect(boxBufferAtPacked.get(18)).toBe(3);

    expect(requireStation(state, "packer").flow).toBe("blocked");
    expect(state.buffers[BOX_BUFFER_INDEX]).toBe(BOX_BUFFER_CAPACITY);
    const packedWhileBlocked = state.packed;

    for (let t = 0; t < 40; t++) {
      state = stepFactory(state, rng);
      expect(state.buffers[BOX_BUFFER_INDEX]).toBe(BOX_BUFFER_CAPACITY);
      expect(state.packed).toBe(packedWhileBlocked);
    }

    state = repairStation(state, "palletizer").state;
    for (let t = 0; t < REPAIR_TICKS + 40; t++) state = stepFactory(state, rng);
    expect(requireStation(state, "packer").flow).toBe("running");
    expect(state.packed).toBeGreaterThan(packedWhileBlocked);
  });

  it("fills a pallet with 5 boxes, runs an 8 s swap, logs one event, and resets", () => {
    const rng = createRng(42);
    let state = createFactory(rng);

    for (let t = 0; t < 600 && state.palletSwapTicksLeft === 0; t++) {
      state = stepFactory(state, rng);
    }

    expect(PALLET_CAPACITY).toBe(5);
    expect(PALLET_SWAP_TICKS).toBe(Math.round(8 / TICK_SECONDS));
    expect(state.palletBoxes).toBe(PALLET_CAPACITY);
    expect(state.palletSwapTicksLeft).toBe(PALLET_SWAP_TICKS);
    expect(state.palletsShipped).toBe(0);
    expect(requireStation(state, "palletizer").flow).toBe("blocked");

    for (let t = 1; t < PALLET_SWAP_TICKS; t++) {
      state = stepFactory(state, rng);
      expect(state.palletSwapTicksLeft).toBe(PALLET_SWAP_TICKS - t);
      expect(state.palletBoxes).toBe(PALLET_CAPACITY);
      expect(state.palletsShipped).toBe(0);
      expect(requireStation(state, "palletizer").flow).toBe("blocked");
    }

    state = stepFactory(state, rng);
    expect(state.palletSwapTicksLeft).toBe(0);
    expect(state.palletsShipped).toBe(1);
    expect(state.palletBoxes).toBe(0);
    expect(state.events.at(-1)).toEqual({
      tick: state.tick,
      stationId: "palletizer",
      kind: "pallet_shipped",
      message: "The forklift took a full pallet away.",
    });
  });

  it("completes an active forklift swap even if the palletizer jams during it", () => {
    const rng = createRng(42);
    let state = createFactory(rng);
    for (let t = 0; t < 600 && state.palletSwapTicksLeft === 0; t++) {
      state = stepFactory(state, rng);
    }
    expect(state.palletSwapTicksLeft).toBe(PALLET_SWAP_TICKS);

    for (let t = 0; t < 4; t++) state = stepFactory(state, rng);
    state = injectFault(state, "palletizer", "jam");

    for (let t = 0; t < PALLET_SWAP_TICKS - 5; t++) {
      state = stepFactory(state, rng);
      expect(state.palletSwapTicksLeft).toBeGreaterThan(0);
      expect(requireStation(state, "palletizer").flow).toBe("stopped");
      expect(requireStation(state, "palletizer").stopReason).toBe("jam");
      expect(state.palletsShipped).toBe(0);
    }

    state = stepFactory(state, rng);
    expect(state.palletSwapTicksLeft).toBe(0);
    expect(state.palletsShipped).toBe(1);
    expect(state.palletBoxes).toBe(0);
    expect(requireStation(state, "palletizer").flow).toBe("stopped");
    expect(
      state.events.some(
        (ev) => ev.message === "The forklift took a full pallet away.",
      ),
    ).toBe(true);
  });
});
