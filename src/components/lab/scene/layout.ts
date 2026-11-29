import {
  BUFFER_CAPACITY,
  STATIONS,
  type FactoryState,
} from "../../../lib/factory/factory";

export const STATION_SPACING = 3.2;
export const STATION_HALF_SPAN = 0.7;
export const CONVEYOR_LENGTH = STATION_SPACING - STATION_HALF_SPAN * 2;
export const BELT_TOP_Y = 0.52;
export const BOTTLE_RADIUS = 0.11;
export const BOTTLE_HEIGHT = 0.42;
export const BOTTLE_Y = BELT_TOP_Y + BOTTLE_HEIGHT / 2;
export const BUFFER_MARGIN = 0.28;
export const BUFFER_SLOT_STEP = 0.4;
export const MAX_BOTTLES = 40;
export const BOTTLES_PER_CASE = 6;
export const MAX_CASE_STACK = 6;
export const FIT_WIDTH = 17.6;
export const FIT_HEIGHT = 8.8;

/** Target 3D position for one visible bottle instance. */
export interface BottleTarget {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Geometry span of the conveyor segment between two adjacent stations. */
export interface ConveyorSegment {
  readonly startX: number;
  readonly endX: number;
  readonly centerX: number;
  readonly length: number;
}

/** World X center for the station at a given index in STATIONS order. */
export function stationX(index: number): number {
  return (index - (STATIONS.length - 1) / 2) * STATION_SPACING;
}

/** World X span of the conveyor connecting station i to station i + 1. */
export function conveyorSegment(index: number): ConveyorSegment {
  const startX = stationX(index) + STATION_HALF_SPAN;
  const endX = stationX(index + 1) - STATION_HALF_SPAN;
  return {
    startX,
    endX,
    centerX: (startX + endX) / 2,
    length: endX - startX,
  };
}

/** Compute world positions with stable keys for every visible bottle. */
export function bottleTargets(state: FactoryState): BottleTarget[] {
  const targets: BottleTarget[] = [];

  for (let i = 0; i < state.stations.length; i++) {
    const st = state.stations[i];
    if (!st || !st.hasBottle) continue;
    const t = Math.max(0, Math.min(1, st.progress));
    const x = stationX(i) - STATION_HALF_SPAN + t * (STATION_HALF_SPAN * 2);
    targets.push({ key: `station-${st.spec.id}`, x, y: BOTTLE_Y, z: 0 });
  }

  const segmentCount = Math.min(
    state.buffers.length,
    Math.max(0, state.stations.length - 1),
  );
  for (let i = 0; i < segmentCount; i++) {
    const raw = state.buffers[i] ?? 0;
    const count = Math.min(BUFFER_CAPACITY, Math.max(0, Math.floor(raw)));
    const { endX } = conveyorSegment(i);
    for (let k = 0; k < count; k++) {
      const x = endX - BUFFER_MARGIN - k * BUFFER_SLOT_STEP;
      targets.push({ key: `buffer-${i}-${k}`, x, y: BOTTLE_Y, z: 0 });
    }
  }

  return targets;
}

/** Number of closed cases stacked at the packer exit, growing slowly and capped. */
export function caseStackCount(packed: number): number {
  return Math.min(
    MAX_CASE_STACK,
    Math.floor(Math.max(0, packed) / BOTTLES_PER_CASE),
  );
}

/** Orthographic zoom factor so the entire line fits within the viewport size. */
export function computeOrthoZoom(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1;
  return Math.min(width / FIT_WIDTH, height / FIT_HEIGHT);
}
