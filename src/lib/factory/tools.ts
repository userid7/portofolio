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
  def("getLineStatus", "Get line counters, speed, and station states.", {}),
  def("getStation", "Get readings, z-scores, and fault state.", { id: P.id }),
  def("injectFault", "Inject a station fault.", { id: P.id, kind: P.kind }),
  def("repairStation", "Repair a faulted or stopped station.", { id: P.id }),
  def("setLineSpeed", "Set speed (50 to 120).", { percent: P.percent }),
  def("explainAlarm", "Explain a station alarm in one sentence.", { id: P.id }),
] as const;

export type ToolDeclaration = (typeof TOOLS)[number];
export type ToolName = ToolDeclaration["name"];

const ok = (state: S, data: Data): R => ({ state, result: { ok: true, data } });
const err = (state: S, error: string): R => ({
  state,
  result: { ok: false, error },
});

function readEnum<T extends string>(v: unknown, list: readonly T[], k: string) {
  if (typeof v !== "string") return new Error(`${k} must be a string.`);
  return list.find((x) => x === v) ?? new Error(`Unknown ${k} "${v}".`);
}

function readSpeed(v: unknown) {
  if (typeof v !== "number" || !Number.isInteger(v))
    return new Error("percent must be an integer.");
  if (v < 50 || v > 120) return new Error("percent must be 50 to 120.");
  return v;
}

/** Validate arguments against TOOLS schemas and execute a factory tool purely. */
export function runTool(s: S, name: string, args: unknown): R {
  const spec = TOOLS.find((t) => t.name === name);
  if (!spec) return err(s, `Unknown tool "${name}".`);
  if (typeof args !== "object" || args === null || Array.isArray(args))
    return err(s, `Arguments for ${name} must be an object.`);
  const raw = args as Data;
  const { properties, required } = spec.parameters;
  const extra = Object.keys(raw).find((k) => !Object.hasOwn(properties, k));
  if (extra) return err(s, `Unexpected argument "${extra}" for ${name}.`);
  const miss = required.find((k) => raw[k] === undefined);
  if (miss) return err(s, `Missing argument "${miss}" for ${name}.`);
  if (spec.name === "getLineStatus") {
    const stations = s.stations.map((st) => ({
      id: st.spec.id,
      name: st.spec.name,
      flow: st.flow,
      status: st.status,
      score: Math.round(st.score * 10) / 10,
    }));
    const { packed, rejected, packedLastMinute, speedPercent } = s;
    const data = { stations, packed, rejected, packedLastMinute, speedPercent };
    return ok(s, data);
  }
  if (spec.name === "setLineSpeed") {
    const p = readSpeed(raw.percent);
    if (p instanceof Error) return err(s, p.message);
    const next = f.setLineSpeed(s, p);
    return ok(next, { speedPercent: p, message: `Line speed set to ${p}%.` });
  }
  const id = readEnum(raw.id, f.STATION_IDS, "station id");
  if (id instanceof Error) return err(s, id.message);
  const st = f.getStationById(s, id);
  if (!st) return err(s, `Unknown station id "${id}".`);
  if (spec.name === "getStation") {
    const { score, status, flow, stopReason } = st;
    const reading = { ...(st.readings.at(-1) ?? st.spec.nominal) };
    const fault = st.fault ? { ...st.fault } : null;
    const base = { id, name: st.spec.name, reading, z: { ...st.z }, fault };
    return ok(s, { ...base, score, status, flow, stopReason });
  }
  if (spec.name === "explainAlarm")
    return ok(s, { id, status: st.status, explanation: f.explainStation(st) });
  if (spec.name === "repairStation") {
    const out = f.repairStation(s, id);
    return ok(out.state, { id, started: out.started, message: out.message });
  }
  const kind = readEnum(raw.kind, f.FAULT_KINDS, "fault kind");
  if (kind instanceof Error) return err(s, kind.message);
  const next = f.injectFault(s, id, kind);
  const message = next.events.at(-1)?.message ?? `Injected ${kind} on ${id}.`;
  return ok(next, { id, kind, message });
}
