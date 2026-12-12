import * as f from "./factory";

type Data = Record<string, unknown>;
type S = f.FactoryState;

export interface SchemaProp {
  readonly type: "string" | "integer";
  readonly description: string;
  readonly enum?: readonly string[];
  readonly minimum?: number;
  readonly maximum?: number;
}

export type ToolResult =
  | { readonly ok: true; readonly data: Data }
  | { readonly ok: false; readonly error: string };

export interface ToolRunResult {
  readonly state: S;
  readonly result: ToolResult;
}
type R = ToolRunResult;

const P: Record<"id" | "kind" | "percent", SchemaProp> = {
  id: { type: "string", enum: f.STATION_IDS, description: "Station id." },
  kind: { type: "string", enum: f.FAULT_KINDS, description: "Fault kind." },
  percent: { type: "integer", minimum: 50, maximum: 120, description: "Speed" },
};

const def = <const N extends string>(
  name: N,
  description: string,
  properties: Record<string, SchemaProp>,
) => ({
  name,
  description,
  parameters: {
    type: "object" as const,
    properties,
    required: Object.keys(properties),
    additionalProperties: false as const,
  },
});

export const TOOLS = [
  def(
    "getLineStatus",
    "Get line counters, pallet status, speed, station states with stop reasons and fault kinds, buffers, and the last 5 events.",
    {},
  ),
  def("getStation", "Get readings, z-scores, and fault state.", { id: P.id }),
  def("injectFault", "Inject a station fault.", { id: P.id, kind: P.kind }),
  def("repairStation", "Repair a faulted or stopped station.", { id: P.id }),
  def("setLineSpeed", "Set speed (50 to 120).", { percent: P.percent }),
  def("explainAlarm", "Explain a station alarm in one sentence.", { id: P.id }),
] as const;

export type ToolDeclaration = (typeof TOOLS)[number];
export type ToolName = ToolDeclaration["name"];

const res = (state: S, result: ToolResult): R => ({ state, result });
const ok = (state: S, data: Data) => res(state, { ok: true, data });

function readEnum<T extends string>(v: unknown, list: readonly T[], k: string) {
  if (typeof v !== "string") return new Error(`${k} must be a string.`);
  return list.find((x) => x === v) ?? new Error(`Unknown ${k} "${v}".`);
}

/** Validate arguments against TOOLS schemas and execute a factory tool purely. */
export function runTool(s: S, name: string, args: unknown): R {
  const fail = (error: string) => res(s, { ok: false, error });
  const spec = TOOLS.find((t) => t.name === name);
  if (!spec) return fail(`Unknown tool "${name}".`);
  if (typeof args !== "object" || args === null || Array.isArray(args))
    return fail(`Arguments for ${name} must be an object.`);
  const raw = args as Data;
  const { properties, required } = spec.parameters;
  const extra = Object.keys(raw).find((k) => !Object.hasOwn(properties, k));
  if (extra) return fail(`Unexpected argument "${extra}" for ${name}.`);
  const miss = required.find((k) => raw[k] === undefined);
  if (miss) return fail(`Missing argument "${miss}" for ${name}.`);
  const onSt = (fn: (id: f.StationId, st: f.StationState) => R): R => {
    const id = readEnum(raw.id, f.STATION_IDS, "station id");
    if (id instanceof Error) return fail(id.message);
    const st = f.getStationById(s, id);
    return st ? fn(id, st) : fail(`Unknown station id "${id}".`);
  };
  const tool = spec.name;
  switch (tool) {
    case "getLineStatus": {
      const stations = s.stations.map((st) => {
        const { id, name } = st.spec;
        const score = Math.round(st.score * 10) / 10;
        const faultKind = st.fault ? st.fault.kind : null;
        return {
          id,
          name,
          flow: st.flow,
          status: st.status,
          score,
          stopReason: st.stopReason,
          faultKind,
        };
      });
      const buffers = [...s.buffers];
      const events = s.events
        .slice(-5)
        .map(({ tick, stationId, kind, message }) => ({
          tick,
          stationId,
          kind,
          message,
        }));
      const {
        packed,
        rejected,
        packedLastMinute,
        speedPercent,
        palletBoxes,
        palletsShipped,
        palletSwapTicksLeft,
      } = s;
      const d = {
        stations,
        packed,
        rejected,
        packedLastMinute,
        palletBoxes,
        palletsShipped,
        palletSwapRunning: palletSwapTicksLeft > 0,
        speedPercent,
        buffers,
        events,
      };
      return ok(s, d);
    }
    case "setLineSpeed": {
      const p = raw.percent;
      if (typeof p !== "number" || !Number.isInteger(p))
        return fail("percent must be an integer.");
      if (p < 50 || p > 120) return fail("percent must be 50 to 120.");
      const next = f.setLineSpeed(s, p);
      return ok(next, { speedPercent: p, message: `Line speed set to ${p}%.` });
    }
    case "getStation":
      return onSt((id, st) => {
        const { score, status, flow, stopReason, z } = st;
        const reading = { ...st.readings.at(-1) };
        const fault = st.fault ? { ...st.fault } : null;
        const base = { id, name: st.spec.name, reading, z: { ...z }, fault };
        return ok(s, { ...base, score, status, flow, stopReason });
      });
    case "explainAlarm":
      return onSt((id, st) =>
        ok(s, { id, status: st.status, explanation: f.explainStation(st) }),
      );
    case "repairStation":
      return onSt((id) => {
        const { state, started, message } = f.repairStation(s, id);
        return ok(state, { id, started, message });
      });
    case "injectFault":
      return onSt((id, st) => {
        const kind = readEnum(raw.kind, f.FAULT_KINDS, "fault kind");
        if (kind instanceof Error) return fail(kind.message);
        const n = st.spec.name;
        if (st.stopReason === "repair") return fail(`${n} is being repaired.`);
        if (st.fault) return fail(`${n} already has a fault; repair it first.`);
        const next = f.injectFault(s, id, kind);
        return ok(next, { id, kind, message: next.events.at(-1)?.message });
      });
    default: {
      const neverTool: never = tool;
      return fail(`Unknown tool "${neverTool}".`);
    }
  }
}
