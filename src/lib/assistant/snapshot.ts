import * as f from "../factory/factory";
import { WINDOW } from "../lab/detector";
import { SENSORS, type Reading, type Sensor } from "../lab/machines";

const [MAX_EVENTS, MAX_MSG, MAX_Z, MAX_N] = [10, 200, 50, 10_000_000];
const FLOWS = ["running", "starved", "blocked", "stopped"] as const;
const STOPS = ["jam", "tripped", "repair"] as const;
const STATUSES = ["healthy", "drifting", "faulty"] as const;
const EV1 = ["fault_injected", "status_changed", "tripped"] as const;
const EV2 = [
  "repair_started",
  "repaired",
  "speed_changed",
  "pallet_shipped",
] as const;
const EV_KINDS: readonly f.EventKind[] = [...EV1, ...EV2];
const TOP_KEYS = [
  "tick",
  "speed",
  "counters",
  "palletBoxes",
  "palletsShipped",
  "palletSwapTicksLeft",
  "buffers",
  "stations",
  "events",
];
const CNT_KEYS = ["packed", "rejected", "packedLastMinute"];
const SK = "id flow stopReason repairTicksLeft fault status score z reading";
const IDLE = { hasBottle: false, progress: 0, faultyTicks: 0 };

export type StationSnapshot = Pick<
  f.StationState,
  "flow" | "stopReason" | "repairTicksLeft" | "fault" | "status" | "score" | "z"
> & { readonly id: f.StationId; readonly reading: Reading };

type Cnt = Readonly<Record<"packed" | "rejected" | "packedLastMinute", number>>;
export interface Snapshot {
  readonly tick: number;
  readonly speed: number;
  readonly counters: Cnt;
  readonly palletBoxes: number;
  readonly palletsShipped: number;
  readonly palletSwapTicksLeft: number;
  readonly buffers: readonly number[];
  readonly stations: readonly StationSnapshot[];
  readonly events: readonly f.FactoryEvent[];
}

export type ParseSnapshotResult =
  | { readonly ok: true; readonly snapshot: Snapshot }
  | { readonly ok: false; readonly error: string };

type Obj = Record<string, unknown>;
type Bound = (s: Sensor) => number;
class Bad extends Error {}
function bad(m: string): never {
  throw new Bad(m);
}

function obj(v: unknown, keys: readonly string[], l: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) bad(`${l} !obj`);
  const o = v as Obj;
  for (const k of Object.keys(o)) if (!keys.includes(k)) bad(`+${k} in ${l}`);
  for (const k of keys) if (!Object.hasOwn(o, k)) bad(`-${k} in ${l}`);
  return o;
}

const arr = (v: unknown, n: number, eq: boolean, l: string): unknown[] =>
  Array.isArray(v) && (eq ? v.length === n : v.length <= n) ? v : bad(l);

function num(v: unknown, lo: number, hi: number, l: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) bad(`${l} not finite.`);
  return v < lo || v > hi ? bad(`${l} out of range.`) : v;
}

function int(v: unknown, lo: number, hi: number, l: string): number {
  return Number.isInteger(v) ? num(v, lo, hi, l) : bad(`${l} not int.`);
}

function pick<T extends string>(v: unknown, list: readonly T[], l: string): T {
  if (typeof v !== "string") bad(`${l} must be a string.`);
  return list.find((x) => x === v) ?? bad(`Invalid ${l}.`);
}

const opt = <T extends string>(v: unknown, list: readonly T[], l: string) =>
  v === null ? null : pick(v, list, l);

function vec(v: unknown, lo: number, hi: Bound, l: string): Reading {
  const o = obj(v, SENSORS, l);
  const [t, b, c] = SENSORS.map((s) => num(o[s], lo, hi(s), `${l}.${s}`));
  return { temperature: t ?? 0, vibration: b ?? 0, current: c ?? 0 };
}

function parseStation(raw: unknown, i: number): StationSnapshot {
  const spec = f.STATIONS[i] ?? bad("Invalid station index.");
  const l = `stations[${i}]`;
  const s = obj(raw, SK.split(" "), l);
  if (s.id !== spec.id) bad(`${l}.id out of order.`);
  const fo = s.fault === null ? null : obj(s.fault, ["kind", "age"], "fault");
  const fault = fo && {
    kind: pick(fo.kind, f.FAULT_KINDS, "fault.kind"),
    age: int(fo.age, 0, MAX_N, "fault.age"),
  };
  return {
    id: spec.id,
    flow: pick(s.flow, FLOWS, `${l}.flow`),
    stopReason: opt(s.stopReason, STOPS, `${l}.stop`),
    repairTicksLeft: int(s.repairTicksLeft, 0, f.REPAIR_TICKS, "repair"),
    fault,
    status: pick(s.status, STATUSES, `${l}.status`),
    score: num(s.score, 0, MAX_Z, `${l}.score`),
    z: vec(s.z, -MAX_Z, () => MAX_Z, `${l}.z`),
    reading: vec(s.reading, 0, (k) => 10 * spec.nominal[k], `${l}.reading`),
  };
}

function parseEvent(raw: unknown, i: number): f.FactoryEvent {
  const l = `events[${i}]`;
  const e = obj(raw, ["tick", "stationId", "kind", "message"], l);
  if (typeof e.message !== "string" || e.message.length > MAX_MSG) bad(l);
  return {
    tick: int(e.tick, 0, MAX_N, `${l}.tick`),
    stationId: opt(e.stationId, f.STATION_IDS, `${l}.id`),
    kind: pick(e.kind, EV_KINDS, `${l}.kind`),
    message: e.message,
  };
}

/** Encode a FactoryState into a compact snapshot without baselines, names, or histories. */
export function toSnapshot(s: f.FactoryState): Snapshot {
  const { packed, rejected, packedLastMinute } = s;
  return {
    tick: s.tick,
    speed: s.speedPercent,
    counters: { packed, rejected, packedLastMinute },
    palletBoxes: s.palletBoxes,
    palletsShipped: s.palletsShipped,
    palletSwapTicksLeft: s.palletSwapTicksLeft,
    buffers: [...s.buffers],
    stations: s.stations.map((st) => ({
      id: st.spec.id,
      flow: st.flow,
      stopReason: st.stopReason,
      repairTicksLeft: st.repairTicksLeft,
      fault: st.fault ? { ...st.fault } : null,
      status: st.status,
      score: st.score,
      z: { ...st.z },
      reading: { ...(st.readings.at(-1) ?? st.spec.nominal) },
    })),
    events: s.events
      .slice(-MAX_EVENTS)
      .map((e) => ({ ...e, message: e.message.slice(0, MAX_MSG) })),
  };
}

/** Validate unknown JSON into a closed, range-checked Snapshot. */
export function parseSnapshot(json: unknown): ParseSnapshotResult {
  try {
    const o = obj(json, TOP_KEYS, "snapshot");
    const c = obj(o.counters, CNT_KEYS, "counters");
    const counters: Cnt = {
      packed: int(c.packed, 0, MAX_N, "counters.packed"),
      rejected: int(c.rejected, 0, MAX_N, "counters.rejected"),
      packedLastMinute: int(c.packedLastMinute, 0, MAX_N, "counters.lastMin"),
    };
    const bufs = arr(o.buffers, f.STATIONS.length - 1, true, "buffers");
    const sts = arr(o.stations, f.STATIONS.length, true, "stations");
    const evs = arr(o.events, MAX_EVENTS, false, "events");
    return {
      ok: true,
      snapshot: {
        tick: int(o.tick, 0, MAX_N, "tick"),
        speed: int(o.speed, 50, 120, "speed"),
        counters,
        palletBoxes: int(o.palletBoxes, 0, f.PALLET_CAPACITY, "palletBoxes"),
        palletsShipped: int(o.palletsShipped, 0, MAX_N, "palletsShipped"),
        palletSwapTicksLeft: int(
          o.palletSwapTicksLeft,
          0,
          f.PALLET_SWAP_TICKS,
          "palletSwapTicksLeft",
        ),
        buffers: Array.from(bufs, (b, i) =>
          int(b, 0, f.bufferCapacity(i), "buf"),
        ),
        stations: Array.from(sts, (st, i) => parseStation(st, i)),
        events: Array.from(evs, (ev, i) => parseEvent(ev, i)),
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Bad ? err.message : "Invalid." };
  }
}

/** Rebuild a FactoryState from a validated Snapshot, padding histories to WINDOW. */
export function fromSnapshot(s: Snapshot): f.FactoryState {
  const stations: f.StationState[] = f.STATIONS.map((spec, i) => {
    const st = s.stations[i] ?? bad(`Missing station "${spec.id}".`);
    return {
      spec,
      baseline: { mean: { ...spec.nominal }, std: { ...spec.noise } },
      fault: st.fault ? { ...st.fault } : null,
      readings: Array.from({ length: WINDOW }, () => ({ ...st.reading })),
      scores: Array.from({ length: WINDOW }, () => st.score),
      z: { ...st.z },
      score: st.score,
      status: st.status,
      flow: st.flow,
      stopReason: st.stopReason,
      ...IDLE,
      repairTicksLeft: st.repairTicksLeft,
    };
  });
  return {
    tick: s.tick,
    speedPercent: s.speed,
    stations,
    buffers: [...s.buffers],
    packed: s.counters.packed,
    rejected: s.counters.rejected,
    palletBoxes: s.palletBoxes,
    palletsShipped: s.palletsShipped,
    palletSwapTicksLeft: s.palletSwapTicksLeft,
    packedLastMinute: s.counters.packedLastMinute,
    packedTicks: [],
    events: s.events.map((e) => ({ ...e })),
  };
}
