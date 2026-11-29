import type { FactoryState } from "../../../lib/factory/factory";
import { BUFFER_CAPACITY, STATIONS } from "../../../lib/factory/factory";

export const STATION_SPACING = 3.2;
export const STATION_HALF_SPAN = 0.7;
export const CONVEYOR_LENGTH = STATION_SPACING - STATION_HALF_SPAN * 2;
export const BOTTLE_RADIUS = 0.11;
export const BOTTLE_HEIGHT = 0.42;
export const BOTTLE_Y = 0.52 + BOTTLE_HEIGHT / 2;
export const MAX_BOTTLES = 40;
export const MAX_CASE_STACK = 6;
export const FIT_WIDTH = 17.6;
export const FIT_HEIGHT = 8.8;

export type BottleTarget = { key: string; x: number; y: number; z: number };

/** World X center for the station at a given index in STATIONS order. */
export function stationX(index: number): number {
  return (index - (STATIONS.length - 1) / 2) * STATION_SPACING;
}

/** World X span of the conveyor connecting station i to station i + 1. */
export function conveyorSegment(index: number) {
  const startX = stationX(index) + STATION_HALF_SPAN;
  const endX = stationX(index + 1) - STATION_HALF_SPAN;
  return { startX, endX, centerX: (startX + endX) / 2, length: endX - startX };
}

/** Compute world positions with stable keys for every visible bottle. */
export function bottleTargets(state: FactoryState): BottleTarget[] {
  const out: BottleTarget[] = [];
  const hw = STATION_HALF_SPAN;
  const { stations, buffers } = state;
  stations.forEach((st, i) => {
    if (!st.hasBottle) return;
    const t = Math.max(0, Math.min(1, st.progress));
    out.push({
      key: `station-${st.spec.id}`,
      x: stationX(i) - hw + t * hw * 2,
      y: BOTTLE_Y,
      z: 0,
    });
  });
  const segs = Math.min(buffers.length, Math.max(0, stations.length - 1));
  for (let i = 0; i < segs; i++) {
    const raw = Math.floor(buffers[i] ?? 0);
    const count = Math.min(BUFFER_CAPACITY, Math.max(0, raw));
    const { endX } = conveyorSegment(i);
    for (let k = 0; k < count; k++)
      out.push({
        key: `buffer-${i}-${k}`,
        x: endX - 0.28 - k * 0.4,
        y: BOTTLE_Y,
        z: 0,
      });
  }
  return out;
}

/** Number of closed cases stacked at the packer exit, growing slowly and capped. */
export function caseStackCount(packed: number): number {
  return Math.min(MAX_CASE_STACK, Math.floor(Math.max(0, packed) / 6));
}

/** Orthographic zoom factor so the entire line fits within the viewport size. */
export function computeOrthoZoom(w: number, h: number): number {
  return w <= 0 || h <= 0 ? 1 : Math.min(w / FIT_WIDTH, h / FIT_HEIGHT);
}
