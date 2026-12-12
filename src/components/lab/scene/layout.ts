import type { FactoryState, StationId } from "../../../lib/factory/factory";
import {
  BOX_BUFFER_CAPACITY,
  BOX_BUFFER_INDEX,
  BUFFER_CAPACITY,
  STATIONS,
} from "../../../lib/factory/factory";

export const STATION_SPACING = 3.2;
export const STATION_HALF_SPAN = 0.7;
export const CONVEYOR_LENGTH = STATION_SPACING - STATION_HALF_SPAN * 2;
export const ENTRY_BELT_LENGTH = 1.2;
export const BOTTLE_RADIUS = 0.11;
export const BOTTLE_HEIGHT = 0.42;
export const BOTTLE_Y = 0.52 + BOTTLE_HEIGHT / 2;
export const MAX_BOTTLES = 40;
export const BOX_WIDTH = 0.5;
export const BOX_HEIGHT = 0.3;
export const BOX_DEPTH = 0.42;
export const BOX_BELT_TOP_Y = 0.52;
export const BOX_BELT_Y = BOX_BELT_TOP_Y + BOX_HEIGHT / 2;
export const BOX_BELT_START_X = 3.96;
export const BOX_BELT_LENGTH = 1.6;
export const BOX_BELT_END_X = BOX_BELT_START_X + BOX_BELT_LENGTH;
export const BOX_BELT_CENTER_X = (BOX_BELT_START_X + BOX_BELT_END_X) / 2;
export const BOX_PICK_X = 5.31;
export const BOX_SPACING = 0.55;
export const PALLET_OFFSET_X = 1.3;
export const PALLET_TOP_Y = 0.16;
export const FIT_WIDTH = 18.2;
export const FIT_HEIGHT = 8.8;
export const CAM_TARGET: [number, number, number] = [0.65, 0.9, 0];
export const CAM_POS: [number, number, number] = [7.924, 15.007, 18.003];

export type BottleTarget = { key: string; x: number; y: number; z: number };

/** World X center for the station at a given index in STATIONS order. */
export function stationX(index: number): number {
  return (index - (STATIONS.length - 1) / 2) * STATION_SPACING;
}

/** World X center for the station with a given id. */
export function stationXById(id: StationId): number {
  const idx = STATIONS.findIndex((s) => s.id === id);
  return idx >= 0 ? stationX(idx) : 0;
}

export const ENTRY_BELT_CENTER_X =
  stationX(0) - STATION_HALF_SPAN - ENTRY_BELT_LENGTH / 2;
export const PALLET_X = stationXById("palletizer") + PALLET_OFFSET_X;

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
    if (!st.hasBottle || st.spec.id === "palletizer") return;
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
    if (i === BOX_BUFFER_INDEX) continue;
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

/** Compute world positions for queued closed boxes between packer and palletizer. */
export function boxTargets(state: FactoryState): BottleTarget[] {
  const raw = Math.floor(state.buffers[BOX_BUFFER_INDEX] ?? 0);
  const count = Math.min(BOX_BUFFER_CAPACITY, Math.max(0, raw));
  const out: BottleTarget[] = [];
  for (let k = 0; k < count; k++) {
    out.push({
      key: `box-${k}`,
      x: BOX_PICK_X - k * BOX_SPACING,
      y: BOX_BELT_Y,
      z: 0,
    });
  }
  return out;
}

/** Orthographic zoom factor so the entire line fits within the viewport size. */
export function computeOrthoZoom(w: number, h: number): number {
  return w <= 0 || h <= 0 ? 1 : Math.min(w / FIT_WIDTH, h / FIT_HEIGHT);
}
