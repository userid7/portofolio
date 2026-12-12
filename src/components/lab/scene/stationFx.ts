import * as THREE from "three";
import type { StationId, StopReason } from "../../../lib/factory/factory";
import { THRESHOLDS } from "../../../lib/lab/detector";

export const MAX_SHAKE_AMP = 0.035;
export const MAX_HEAT_TINT = 0.35;
export const JOLT_AMP = 0.06;
export const JOLT_DURATION = 0.5;
export const HEAT_LOOP_SECONDS = 1.2;
export const HEAT_LINE_COUNT = 3;
export const HEAT_RISE = 0.55;

export const FAULT_COLOR = { light: "#b91c1c", dark: "#f87171" } as const;

export const HEAT_BASE_Y: Record<StationId, number> = {
  filler: 2.1,
  capper: 1.6,
  inspection: 1.65,
  packer: 1.85,
  palletizer: 1.45,
};

export const HEAT_OFFSETS: readonly (readonly [number, number])[] = [
  [-0.28, 0.08],
  [0, -0.06],
  [0.28, 0.04],
];

const NOOP: THREE.Object3D["raycast"] = () => {};

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/** Vibration shake amplitude for a station body; tripped, repaired, and jammed stations stay still. */
export function shakeAmplitude(
  zVib: number,
  stopReason: StopReason | null,
): number {
  if (stopReason !== null) return 0;
  return MAX_SHAKE_AMP * clamp01((zVib - 1) / 6);
}

/** Body color blend factor toward the theme fault color based on temperature z-score. */
export function heatTintFactor(zTemp: number): number {
  return MAX_HEAT_TINT * clamp01((zTemp - 1) / 6);
}

/** Decaying jolt amplitude over the first 0.5 seconds of a jam. */
export function joltAmplitude(ageSeconds: number): number {
  if (ageSeconds < 0 || ageSeconds >= JOLT_DURATION) return 0;
  return JOLT_AMP * (1 - ageSeconds / JOLT_DURATION);
}

/** Write horizontal x/z shake offset into `out` without allocating. */
export function shakeOffset(
  amp: number,
  timeSeconds: number,
  out: [number, number],
): [number, number] {
  if (amp <= 0) {
    out[0] = 0;
    out[1] = 0;
    return out;
  }
  out[0] = amp * Math.sin(timeSeconds * 53);
  out[1] = amp * Math.sin(timeSeconds * 61 + 1);
  return out;
}

/** Whether rising heat lines should be visible for the given temperature z-score and motion state. */
export function showHeatLines(zTemp: number, motionAllowed: boolean): boolean {
  return motionAllowed && zTemp >= THRESHOLDS.drifting;
}

export interface HeatPhase {
  progress: number;
  opacity: number;
}

/** Normalized rise progress [0, 1) and fade opacity [0, 1] for one staggered heat line. */
export function heatLinePhase(
  timeSeconds: number,
  lineIndex: number,
  out: HeatPhase = { progress: 0, opacity: 0 },
): HeatPhase {
  const raw = timeSeconds / HEAT_LOOP_SECONDS + lineIndex / HEAT_LINE_COUNT;
  const progress = ((raw % 1) + 1) % 1;
  out.progress = progress;
  out.opacity = Math.sin(progress * Math.PI);
  return out;
}

/** Shared wavy vertical polyline geometry for rising heat lines. */
export function createHeatWaveGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    points.push(
      new THREE.Vector3(0.055 * Math.sin(u * Math.PI * 2.5), u * 0.42, 0),
    );
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

/** Build a reusable group of three non-interactive heat lines for one station. */
export function createHeatGroup(
  geo: THREE.BufferGeometry,
  initialMat: THREE.LineBasicMaterial,
): THREE.Group {
  const group = new THREE.Group();
  for (let k = 0; k < HEAT_LINE_COUNT; k++) {
    const line = new THREE.Line(geo, initialMat);
    const offset = HEAT_OFFSETS[k];
    if (offset) line.position.set(offset[0], 0, offset[1]);
    line.raycast = NOOP;
    group.add(line);
  }
  return group;
}

/** Reassign heat line materials after a theme change without rebuilding geometries. */
export function setHeatGroupMaterials(
  group: THREE.Group,
  mats: readonly THREE.LineBasicMaterial[],
): void {
  group.children.forEach((child, k) => {
    const mat = mats[k];
    if (child instanceof THREE.Line && mat) child.material = mat;
  });
}

/** Update shared heat line opacities and cache phases for this frame. */
export function stepHeatMaterials(
  mats: readonly THREE.LineBasicMaterial[],
  timeSeconds: number,
  phases: readonly [HeatPhase, HeatPhase, HeatPhase],
): void {
  for (let k = 0; k < HEAT_LINE_COUNT; k++) {
    const ph = heatLinePhase(timeSeconds, k, phases[k]);
    const mat = mats[k];
    if (mat) mat.opacity = ph.opacity;
  }
}

/** Apply temperature tint to a station body material. */
export function applyHeatTint(
  mat: THREE.MeshStandardMaterial,
  base: THREE.Color,
  fault: THREE.Color,
  zTemp: number,
): void {
  mat.color.lerpColors(base, fault, heatTintFactor(zTemp));
}

/** Position and toggle a station's heat-line group for the current frame. */
export function applyStationHeatGroup(
  wrapper: THREE.Group | null | undefined,
  id: StationId,
  visible: boolean,
  phases: readonly [HeatPhase, HeatPhase, HeatPhase],
): void {
  if (!wrapper) return;
  wrapper.visible = visible;
  if (!visible) return;
  const inner = wrapper.children[0];
  if (!inner) return;
  for (let k = 0; k < HEAT_LINE_COUNT; k++) {
    const line = inner.children[k];
    const ph = phases[k];
    if (line && ph) line.position.y = HEAT_BASE_Y[id] + ph.progress * HEAT_RISE;
  }
}
