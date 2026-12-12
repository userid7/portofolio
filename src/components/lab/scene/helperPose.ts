import type { FactoryState, StationId } from "../../../lib/factory/factory";
import {
  repairPhase,
  workerGoal,
  type RepairSpotId,
} from "../../../lib/lab/crew";
import type { HelperMood } from "../../../lib/lab/helper";
import { CAM_POS, CAM_TARGET, stationX, stationXById } from "./layout";

const { sin, atan2, hypot } = Math;

export const HELPER_SCALE = 0.85;
export const NEAR_SCALE = HELPER_SCALE * 2.6;

/** Floor coordinates for the helper's desk on the -z side behind the line. */
export const DESK_POS = { x: 4.0, y: 0, z: -3.2 } as const;
export const DESK_HOVER_Y = 1.35 * HELPER_SCALE;
export const CHAIR_ORIGIN = {
  x: DESK_POS.x,
  y: 0,
  z: DESK_POS.z - 0.8 * HELPER_SCALE,
} as const;
export const CHAIR_SEAT_POS = {
  x: DESK_POS.x,
  y: 0.66 * HELPER_SCALE,
  z: DESK_POS.z - 0.9 * HELPER_SCALE,
} as const;

export type HelperBubbleKind = "d1" | "d2" | "d3" | "talk" | "z";
export type Vec3Tuple = readonly [number, number, number];

export interface HelperPose {
  x: number;
  y: number;
  z: number;
  scale: number;
  facing: number;
  bodyX: number;
  bodyZ: number;
  armLx: number;
  armLz: number;
  armRx: number;
  armRz: number;
  armRScaleY: number;
  sleepArms: boolean;
  eyeScaleY: number;
  spinRate: number;
  bubble: HelperBubbleKind | null;
  bubbleY: number;
  bubbleOpacity: number;
  glowX: number;
  glowVisible: boolean;
  glowPulse: number;
}

const REPAIR_HOVER: Record<RepairSpotId, readonly [number, number, number]> = {
  A: [0.75, 1.4, 1.35],
  C: [-0.7, 1.45, 1.4],
  B: [0.65, 1.5, 1.4],
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const smooth = (s: number) => s * s * (3 - 2 * s);

function normalize3(x: number, y: number, z: number): Vec3Tuple {
  const len = hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function poseWith(
  over: Pick<HelperPose, "x" | "y" | "z" | "facing"> & Partial<HelperPose>,
): HelperPose {
  return {
    scale: HELPER_SCALE,
    bodyX: 0,
    bodyZ: 0,
    armLx: 0,
    armLz: 0,
    armRx: 0,
    armRz: 0,
    armRScaleY: 1,
    sleepArms: false,
    eyeScaleY: 1,
    spinRate: 0,
    bubble: null,
    bubbleY: 0.9,
    bubbleOpacity: 0,
    glowX: 0,
    glowVisible: false,
    glowPulse: 0,
    ...over,
  };
}

/** Compute the close-to-camera active pose spot from camera and look target. */
export function activeSpot(
  camPos: Vec3Tuple = CAM_POS,
  target: Vec3Tuple = CAM_TARGET,
): { x: number; y: number; z: number } {
  const off = normalize3(
    camPos[0] - target[0],
    camPos[1] - target[1],
    camPos[2] - target[2],
  );
  // Camera +X (screen right) is worldUp x off; camera +Y (screen up) is off x right.
  // Screen offsets put it in the empty floor below the line, not on a machine.
  const right = normalize3(off[2], 0, -off[0]);
  const up = normalize3(
    off[1] * right[2] - off[2] * right[1],
    off[2] * right[0] - off[0] * right[2],
    off[0] * right[1] - off[1] * right[0],
  );
  return {
    x: target[0] + 6.0 * off[0] + 0.8 * right[0] - 2.3 * up[0],
    y: target[1] + 6.0 * off[1] + 0.8 * right[1] - 2.3 * up[1],
    z: target[2] + 6.0 * off[2] + 0.8 * right[2] - 2.3 * up[2],
  };
}

export const ACTIVE_POS = activeSpot();

/** Compute where the helper hovers beside `stationId`, opposite the worker during repairs. */
export function helperJobSpot(
  stationId: StationId,
  state: FactoryState,
): { x: number; y: number; z: number; stationX: number } {
  const idx = state.stations.findIndex((st) => st.spec.id === stationId);
  const sx = idx >= 0 ? stationX(idx) : stationXById(stationId);
  const goal = workerGoal(state);
  if (
    goal.kind === "repair" &&
    state.stations[goal.index]?.spec.id === stationId
  ) {
    const ph = repairPhase(goal.elapsed);
    if (ph.phase === "move") {
      const a = REPAIR_HOVER[ph.from.id];
      const b = REPAIR_HOVER[ph.to.id];
      const k = smooth(clamp(ph.progress, 0, 1));
      return {
        x: sx + a[0] + (b[0] - a[0]) * k,
        y: a[1] + (b[1] - a[1]) * k,
        z: a[2] + (b[2] - a[2]) * k,
        stationX: sx,
      };
    }
    const off = REPAIR_HOVER[ph.spot.id];
    return { x: sx + off[0], y: off[1], z: off[2], stationX: sx };
  }
  const dx = stationId === "palletizer" ? -0.75 : 0.75;
  return { x: sx + dx, y: 1.45, z: 1.3, stationX: sx };
}

/** Compute the target pose for a given helper mood, time, and reduced-motion flag. */
export function computeHelperPose(
  mood: HelperMood,
  timeSec: number,
  reduced: boolean,
  jobStationId: StationId | null,
  state: FactoryState,
  camPos: Vec3Tuple = CAM_POS,
  target: Vec3Tuple = CAM_TARGET,
): HelperPose {
  const t = timeSec;
  if (mood === "thinking" || mood === "answering") {
    const spot = activeSpot(camPos, target);
    const bob = reduced ? 0 : 0.05 * HELPER_SCALE * sin(t * 2.4);
    const facing = atan2(camPos[0] - target[0], camPos[2] - target[2]);
    if (mood === "thinking") {
      const dotIdx = Math.floor(t * 3) % 3;
      const bubble: HelperBubbleKind = reduced
        ? "d3"
        : ((["d1", "d2", "d3"] as const)[dotIdx] ?? "d3");
      return poseWith({
        x: spot.x,
        y: spot.y + bob,
        z: spot.z,
        scale: NEAR_SCALE,
        facing,
        bodyX: -0.45,
        bodyZ: reduced ? 0.08 : 0.1 * sin(t * 3),
        spinRate: reduced ? 0 : 26,
        bubble,
        bubbleOpacity: 1,
      });
    }
    return poseWith({
      x: spot.x,
      y: spot.y + bob,
      z: spot.z,
      scale: NEAR_SCALE,
      facing,
      bodyX: -0.45,
      armLz: -0.4,
      armRz: 0.9 + (reduced ? 0 : 0.35 * sin(t * 6)),
      eyeScaleY: reduced ? 1 : t % 1.6 < 0.12 ? 0.15 : 1,
      spinRate: reduced ? 0 : 20,
      bubble: "talk",
      bubbleOpacity: 1,
    });
  }

  if (mood === "asleep") {
    const u = reduced ? 0 : (((t % 2) + 2) % 2) / 2;
    return poseWith({
      x: CHAIR_SEAT_POS.x,
      y: CHAIR_SEAT_POS.y,
      z: CHAIR_SEAT_POS.z,
      facing: 0,
      bodyX: -0.7 + (reduced ? 0 : 0.025 * sin(t * 1.6)),
      bodyZ: 0.14,
      sleepArms: true,
      eyeScaleY: 0.18,
      bubble: "z",
      bubbleY: 0.9 + 0.3 * u,
      bubbleOpacity: 1 - u,
    });
  }

  if (mood === "job") {
    const spot = helperJobSpot(jobStationId ?? "capper", state);
    const bob = reduced ? 0 : 0.05 * HELPER_SCALE * sin(t * 3);
    return poseWith({
      x: spot.x,
      y: spot.y + bob,
      z: spot.z,
      facing: atan2(spot.stationX - spot.x, -spot.z),
      bodyX: 0.12,
      armRx: -1.35,
      armRScaleY: 1.4,
      spinRate: reduced ? 0 : 22,
      glowX: spot.stationX,
      glowVisible: true,
      glowPulse: reduced ? 1 : 0.82 + 0.18 * sin(t * 4),
    });
  }

  const idleBob = reduced ? 0 : 0.07 * HELPER_SCALE * sin(t * 2.2);
  return poseWith({
    x: DESK_POS.x,
    y: DESK_HOVER_Y + idleBob,
    z: DESK_POS.z,
    facing: atan2(1.2 - DESK_POS.x, -DESK_POS.z),
    spinRate: reduced ? 0 : 14,
  });
}
