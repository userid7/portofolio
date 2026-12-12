import * as det from "../lab/detector";
import { SENSORS, SENSOR_INFO } from "../lab/machines";
import type { Reading, Sensor } from "../lab/machines";
import { gaussian, type Rng } from "../lab/rng";

export const TICK_SECONDS = 0.25;
export const BUFFER_CAPACITY = 4;
export const BOX_BOTTLES = 6;
export const BOX_BUFFER_CAPACITY = 3;
export const PALLET_CAPACITY = 5;
export const PALLET_SWAP_TICKS = Math.round(8 / TICK_SECONDS);
export const HISTORY = 40;
export const TRIP_TICKS = 12;
export const MINUTE_TICKS = 240;
export const EVENT_CAP = 50;
export const REPAIR_TICKS = 32;

export type StationId =
  "filler" | "capper" | "inspection" | "packer" | "palletizer";
export const FAULT_KINDS = ["bearing", "overheating", "jam"] as const;
export type FaultKind = (typeof FAULT_KINDS)[number];
export type FlowState = "running" | "starved" | "blocked" | "stopped";
export type StopReason = "jam" | "tripped" | "repair";
export type EventKind =
  | "fault_injected"
  | "status_changed"
  | "tripped"
  | "repair_started"
  | "repaired"
  | "speed_changed"
  | "pallet_shipped";

export interface StationSpec {
  readonly id: StationId;
  readonly name: string;
  readonly cycleSeconds: number;
  readonly nominal: Reading;
  readonly noise: Reading;
}

export interface ActiveFault {
  readonly kind: FaultKind;
  readonly age: number;
}

export interface FactoryEvent {
  readonly tick: number;
  readonly stationId: StationId | null;
  readonly kind: EventKind;
  readonly message: string;
}

export interface StationState {
  readonly spec: StationSpec;
  readonly baseline: det.Baseline;
  readonly fault: ActiveFault | null;
  readonly readings: readonly Reading[];
  readonly scores: readonly number[];
  readonly z: Reading;
  readonly score: number;
  readonly status: det.Status;
  readonly flow: FlowState;
  readonly stopReason: StopReason | null;
  readonly hasBottle: boolean;
  readonly progress: number;
  readonly faultyTicks: number;
  readonly repairTicksLeft: number;
}

export interface FactoryState {
  readonly tick: number;
  readonly speedPercent: number;
  readonly stations: readonly StationState[];
  readonly buffers: readonly number[];
  readonly packed: number;
  readonly rejected: number;
  readonly palletBoxes: number;
  readonly palletsShipped: number;
  readonly palletSwapTicksLeft: number;
  readonly packedLastMinute: number;
  readonly packedTicks: readonly number[];
  readonly events: readonly FactoryEvent[];
}

export interface RepairOutcome {
  readonly state: FactoryState;
  readonly started: boolean;
  readonly message: string;
}

type R3 = readonly [number, number, number];
const SPEC_ROWS: readonly [StationId, string, number, R3, R3][] = [
  ["filler", "Filler", 1.6, [44, 1.6, 11.5], [0.6, 0.05, 0.25]],
  ["capper", "Capper", 1.44, [52, 2.1, 9.0], [0.7, 0.06, 0.2]],
  ["inspection", "Vision inspection", 1.12, [34, 0.4, 2.5], [0.4, 0.015, 0.06]],
  ["packer", "Case packer", 1.76, [48, 1.9, 10.5], [0.6, 0.06, 0.22]],
  ["palletizer", "Robot palletizer", 4, [40, 1.5, 6.0], [0.5, 0.045, 0.15]],
];

export const STATIONS: readonly StationSpec[] = SPEC_ROWS.map(
  ([id, name, cycleSeconds, n, s]) => ({
    id,
    name,
    cycleSeconds,
    nominal: { temperature: n[0], vibration: n[1], current: n[2] },
    noise: { temperature: s[0], vibration: s[1], current: s[2] },
  }),
);
export const STATION_IDS: readonly StationId[] = STATIONS.map((s) => s.id);
export const BOX_BUFFER_INDEX = STATIONS.findIndex((s) => s.id === "packer");

/** Maximum number of items held in the buffer after station `index`. */
export function bufferCapacity(index: number): number {
  return index === BOX_BUFFER_INDEX ? BOX_BUFFER_CAPACITY : BUFFER_CAPACITY;
}

export const FAULT_SPEC: Record<FaultKind, readonly [Sensor, number]> = {
  bearing: ["vibration", 0.96],
  overheating: ["temperature", 1.44],
  jam: ["current", 0],
};

function sample(spec: StationSpec, rng: Rng, f: ActiveFault | null) {
  const r = { ...spec.nominal };
  for (const s of SENSORS) r[s] += gaussian(rng) * spec.noise[s];
  if (f) {
    const [s, rate] = FAULT_SPEC[f.kind];
    const off = rate ? Math.min(rate * f.age * TICK_SECONDS, 30) : 10;
    r[s] += off * spec.noise[s];
  }
  return r;
}

function evaluate(st: Omit<StationState, "z" | "score" | "status">) {
  const z = det.scoreSensors(st.baseline, st.readings);
  const score = det.machineScore(z);
  const scores = [...st.scores, score].slice(-HISTORY);
  return { ...st, z, score, status: det.classify(score), scores };
}

/** What a high reading looks like to a person standing next to the machine. */
const SYMPTOM: Record<Sensor, string> = {
  temperature: "is running hotter than usual",
  vibration: "is shaking more than usual",
  current: "is drawing more power than usual",
};

/** Explain a station's worst sensor and current detector status in plain words. */
export function explainStation(st: StationState): string {
  let worst: Sensor = SENSORS[0];
  for (const s of SENSORS) if (st.z[s] > st.z[worst]) worst = s;
  const label = SENSOR_INFO[worst].label.toLowerCase();
  const dev = st.z[worst].toFixed(1);
  const n = Math.min(st.readings.length, det.WINDOW);
  const scale = `${dev} on the unusual scale (fault at ${det.THRESHOLDS.faulty}) over the last ${n} readings`;
  if (st.status === "healthy")
    return `${st.spec.name} is running normally. All readings are within its normal range; the most unusual is ${label} at ${scale}.`;
  const verdict = st.status === "faulty" ? "a fault" : "a warning";
  return `${st.spec.name} ${SYMPTOM[worst]}, so it shows ${verdict}. Its ${label} is ${scale}.`;
}

/** Look up a station in the factory state by id. */
export const getStationById = (s: FactoryState, id: StationId) =>
  s.stations.find((st) => st.spec.id === id);

const setSt = (s: FactoryState, id: StationId, p: Partial<StationState>) =>
  s.stations.map((st) => (st.spec.id === id ? { ...st, ...p } : st));

function withEv(
  s: FactoryState,
  stationId: StationId | null,
  kind: EventKind,
  message: string,
  stations = s.stations,
): FactoryState {
  const events = [...s.events, { tick: s.tick, stationId, kind, message }];
  return { ...s, stations, events: events.slice(-EVENT_CAP) };
}

/** Create and calibrate a fresh bottling line with 60 healthy readings per station. */
export function createFactory(rng: Rng): FactoryState {
  const stations = STATIONS.map((spec) => {
    const cal = Array.from({ length: 60 }, () => sample(spec, rng, null));
    return evaluate({
      spec,
      baseline: det.fitBaseline(cal),
      fault: null,
      readings: cal.slice(-HISTORY),
      scores: [],
      flow: "running",
      stopReason: null,
      hasBottle: false,
      progress: 0,
      faultyTicks: 0,
      repairTicksLeft: 0,
    });
  });
  return {
    tick: 0,
    speedPercent: 100,
    stations,
    buffers: [0, 0, 0, 0],
    packed: 0,
    rejected: 0,
    palletBoxes: 0,
    palletsShipped: 0,
    palletSwapTicksLeft: 0,
    packedLastMinute: 0,
    packedTicks: [],
    events: [],
  };
}

function stepSensors(st: StationState, t: number, rng: Rng, e: FactoryEvent[]) {
  let { fault, stopReason, repairTicksLeft, faultyTicks } = st;
  const log = (kind: EventKind, msg: string) =>
    e.push({ tick: t, stationId: st.spec.id, kind, message: msg });
  // The station runs again on the tick the countdown reaches 0.
  if (stopReason === "repair" && --repairTicksLeft <= 0) {
    fault = stopReason = null;
    repairTicksLeft = faultyTicks = 0;
    log("repaired", `${st.spec.name} repair finished and resumed operation.`);
  }
  const f = fault ? { kind: fault.kind, age: fault.age + 1 } : null;
  const readings = [...st.readings, sample(st.spec, rng, f)].slice(-HISTORY);
  const next = evaluate({
    ...st,
    fault: f,
    readings,
    stopReason,
    repairTicksLeft,
  });
  if (next.status !== st.status) log("status_changed", explainStation(next));
  faultyTicks =
    stopReason === null && next.status === "faulty" ? faultyTicks + 1 : 0;
  if (faultyTicks >= TRIP_TICKS) {
    stopReason = "tripped";
    log(
      "tripped",
      `${st.spec.name} stopped itself for safety after 3 seconds at fault.`,
    );
  }
  return { ...next, stopReason, faultyTicks };
}

/** Advance the entire bottling line by one 0.25 second tick. */
export function stepFactory(s: FactoryState, rng: Rng): FactoryState {
  const tick = s.tick + 1;
  const evs: FactoryEvent[] = [];
  const stations = s.stations.map((st) => stepSensors(st, tick, rng, evs));
  const buffers = [...s.buffers];
  const capper = stations.find((st) => st.spec.id === "capper");
  const rejectProb = capper?.status === "healthy" ? 0.02 : 0.25;
  const packedTicks = s.packedTicks.filter((t) => t > tick - MINUTE_TICKS);
  let { packed, rejected, palletBoxes, palletsShipped, palletSwapTicksLeft } =
    s;

  // A forklift swap already under way finishes even if the palletizer stops.
  if (palletSwapTicksLeft > 0) {
    palletSwapTicksLeft--;
    if (palletSwapTicksLeft === 0) {
      palletsShipped++;
      palletBoxes = 0;
      evs.push({
        tick,
        stationId: "palletizer",
        kind: "pallet_shipped",
        message: "The forklift took a full pallet away.",
      });
    }
  }

  for (let i = stations.length - 1; i >= 0; i--) {
    const st = stations[i];
    if (!st) continue;
    const set = (hasBottle: boolean, progress: number, flow: FlowState) =>
      (stations[i] = { ...st, hasBottle, progress, flow });
    if (st.stopReason !== null) {
      set(st.hasBottle, st.progress, "stopped");
      continue;
    }
    let { hasBottle, progress } = st;
    if (!hasBottle) {
      if (st.spec.id === "palletizer" && palletSwapTicksLeft > 0) {
        set(false, 0, "blocked");
        continue;
      }
      const prev = buffers[i - 1] ?? 0;
      if (i > 0 && prev === 0) {
        set(false, st.progress, "starved");
        continue;
      }
      if (i > 0) buffers[i - 1] = prev - 1;
      hasBottle = true;
      progress = 0;
    }
    progress += (TICK_SECONDS * s.speedPercent) / 100 / st.spec.cycleSeconds;
    // Cycle times round up to whole ticks because progress resets to 0.
    if (progress < 1) set(true, progress, "running");
    else if (st.spec.id === "palletizer") {
      palletBoxes++;
      if (palletBoxes >= PALLET_CAPACITY) {
        palletSwapTicksLeft = PALLET_SWAP_TICKS;
        set(false, 0, "blocked");
      } else {
        set(false, 0, "running");
      }
    } else if (st.spec.id === "packer") {
      if ((buffers[i] ?? 0) >= BOX_BUFFER_CAPACITY) {
        set(true, 1, "blocked");
      } else {
        packed++;
        packedTicks.push(tick);
        if (packed % BOX_BOTTLES === 0) buffers[i] = (buffers[i] ?? 0) + 1;
        set(false, 0, "running");
      }
    } else if ((buffers[i] ?? 0) >= BUFFER_CAPACITY) set(true, 1, "blocked");
    else {
      if (st.spec.id === "inspection" && rng() < rejectProb) rejected++;
      else buffers[i] = (buffers[i] ?? 0) + 1;
      set(false, 0, "running");
    }
  }

  let events = s.events;
  if (evs.length) events = [...s.events, ...evs].slice(-EVENT_CAP);
  return {
    ...s,
    tick,
    stations,
    buffers,
    packed,
    rejected,
    palletBoxes,
    palletsShipped,
    palletSwapTicksLeft,
    packedTicks,
    packedLastMinute: packedTicks.length,
    events,
  };
}

/** Inject a bearing wear, overheating, or jam fault onto a station. */
export function injectFault(s: FactoryState, id: StationId, kind: FaultKind) {
  const target = getStationById(s, id);
  if (!target) throw new RangeError(`Unknown station "${id}".`);
  if (target.fault !== null || target.stopReason === "repair") return s;
  const jam = kind === "jam";
  const stop: Partial<StationState> = jam
    ? { stopReason: "jam", flow: "stopped", repairTicksLeft: 0, faultyTicks: 0 }
    : {};
  const label = kind === "bearing" ? "bearing wear" : kind;
  const msg = jam
    ? `Injected jam on ${target.spec.name}, stopping the station.`
    : `Injected ${label} on ${target.spec.name}.`;
  const patch = { fault: { kind, age: 0 }, ...stop };
  return withEv(s, id, "fault_injected", msg, setSt(s, id, patch));
}

/** Start a repair lasting 8 seconds on a faulted or stopped station; no-op if healthy. */
export function repairStation(s: FactoryState, id: StationId): RepairOutcome {
  const t = getStationById(s, id);
  if (!t) throw new RangeError(`Unknown station "${id}".`);
  const skip = (msg: string) => ({ state: s, started: false, message: msg });
  if (t.stopReason === "repair")
    return skip(`${t.spec.name} is already under repair.`);
  if (!t.fault && !t.stopReason && t.status === "healthy")
    return skip(`${t.spec.name} is healthy and does not need repair.`);
  const message = `Started an 8 second repair on ${t.spec.name}.`;
  const stations = setSt(s, id, {
    stopReason: "repair",
    flow: "stopped",
    repairTicksLeft: REPAIR_TICKS,
    faultyTicks: 0,
  });
  const state = withEv(s, id, "repair_started", message, stations);
  return { state, started: true, message };
}

/** Change the line speed percentage (integer 50 to 120). */
export function setLineSpeed(s: FactoryState, percent: number): FactoryState {
  if (!Number.isInteger(percent) || percent < 50 || percent > 120)
    throw new RangeError("Speed must be an integer from 50 to 120.");
  if (percent === s.speedPercent) return s;
  const msg = `Line speed changed from ${s.speedPercent}% to ${percent}%.`;
  return withEv({ ...s, speedPercent: percent }, null, "speed_changed", msg);
}
