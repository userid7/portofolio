import {
  REPAIR_TICKS,
  TICK_SECONDS,
  type FactoryState,
} from "../factory/factory";

/** Total simulated duration of a station repair in seconds. */
export const REPAIR_DURATION = REPAIR_TICKS * TICK_SECONDS;
/** Distance threshold within which stepToward snaps to the target. */
export const ARRIVE_EPS = 0.02;

export type WorkerGoal =
  | { readonly kind: "patrol" }
  | { readonly kind: "warning"; readonly index: number }
  | { readonly kind: "fault"; readonly index: number }
  | { readonly kind: "panic" }
  | {
      readonly kind: "repair";
      readonly index: number;
      readonly elapsed: number;
    };

export type Pos2 = { readonly x: number; readonly z: number };
export type RepairSpotId = "A" | "B" | "C";
export type RepairSpot = {
  readonly id: RepairSpotId;
  readonly dx: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
};

export const REPAIR_SPOTS: Record<RepairSpotId, RepairSpot> = {
  A: { id: "A", dx: -0.5, z: 0.95, faceX: 0.35, faceZ: -1 },
  C: { id: "C", dx: 0.6, z: 0.95, faceX: -0.45, faceZ: -1 },
  B: { id: "B", dx: 0, z: 0.8, faceX: 0, faceZ: -1 },
};

type ActPhase = "hammer" | "tap" | "sweat" | "low";
export type RepairPhase =
  | {
      readonly phase: ActPhase;
      readonly spot: RepairSpot;
      readonly localTime: number;
    }
  | {
      readonly phase: "move";
      readonly from: RepairSpot;
      readonly to: RepairSpot;
      readonly progress: number;
    };

export type StepResult = {
  readonly x: number;
  readonly z: number;
  readonly facing: number;
  readonly arrived: boolean;
};

type Row =
  | readonly [number, number, ActPhase, RepairSpotId]
  | readonly [number, number, "move", RepairSpotId, RepairSpotId];
const SCHEDULE: readonly Row[] = [
  [0, 2, "hammer", "A"],
  [2, 2.6, "move", "A", "C"],
  [2.6, 4.2, "tap", "C"],
  [4.2, 5.4, "sweat", "C"],
  [5.4, 6, "move", "C", "B"],
  [6, REPAIR_DURATION, "low", "B"],
];

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const isDown = (s: FactoryState["stations"][number]) =>
  s.flow === "stopped" || s.status === "faulty";

/** Pick the worker's highest-priority goal from the current factory state. */
export function workerGoal(state: FactoryState): WorkerGoal {
  const st = state.stations;
  const repair = st.findIndex((s) => s.stopReason === "repair");
  const down = st.filter(isDown).length;
  if (down >= 3 && repair < 0) return { kind: "panic" };
  if (repair >= 0) {
    const left = st[repair]?.repairTicksLeft ?? REPAIR_TICKS;
    const elapsed = clamp(
      (REPAIR_TICKS - left) * TICK_SECONDS,
      0,
      REPAIR_DURATION,
    );
    return { kind: "repair", index: repair, elapsed };
  }
  const fault = st.findIndex(isDown);
  if (fault >= 0) return { kind: "fault", index: fault };
  const warn = st.findIndex((s) => s.status === "drifting");
  return warn >= 0 ? { kind: "warning", index: warn } : { kind: "patrol" };
}

/** One plain line describing what the worker is currently doing, for the 3D hover card. */
export function workerHoverText(
  state: FactoryState,
  goal: WorkerGoal = workerGoal(state),
): string {
  const name = (index: number) => state.stations[index]?.spec.name ?? "machine";
  switch (goal.kind) {
    case "patrol":
      return "Walking the line";
    case "warning":
      return `Checking the ${name(goal.index)}`;
    case "fault":
      return `Hurrying to the ${name(goal.index)}`;
    case "panic":
      return `Panicking: ${state.stations.filter(isDown).length} machines are down`;
    case "repair": {
      const secs = Math.ceil(Math.max(0, REPAIR_DURATION - goal.elapsed));
      return `Repairing the ${name(goal.index)}, ${secs} s to go`;
    }
  }
}

/** Map elapsed repair seconds (0..8) onto the multi-spot repair choreography. */
export function repairPhase(elapsed: number): RepairPhase {
  const t = clamp(elapsed, 0, REPAIR_DURATION);
  for (const row of SCHEDULE) {
    if (t >= row[1] && row[1] < REPAIR_DURATION) continue;
    if (row[2] === "move") {
      const progress = clamp((t - row[0]) / (row[1] - row[0]), 0, 1);
      return {
        phase: "move",
        from: REPAIR_SPOTS[row[3]],
        to: REPAIR_SPOTS[row[4]],
        progress,
      };
    }
    return { phase: row[2], spot: REPAIR_SPOTS[row[3]], localTime: t - row[0] };
  }
  return { phase: "low", spot: REPAIR_SPOTS.B, localTime: Math.max(0, t - 6) };
}

/** Advance a ground position toward target by at most speed * dt and compute facing. */
export function stepToward(
  pos: Pos2,
  target: Pos2,
  speed: number,
  dt: number,
): StepResult {
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  const facing = dist > 1e-9 ? Math.atan2(dx, dz) : 0;
  const step = Math.max(0, speed * dt);
  if (dist <= ARRIVE_EPS || step >= dist)
    return { x: target.x, z: target.z, facing, arrived: true };
  const k = step / dist;
  return { x: pos.x + dx * k, z: pos.z + dz * k, facing, arrived: false };
}
