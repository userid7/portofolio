import * as THREE from "three";
import {
  STATION_IDS,
  type FactoryState,
  type StationId,
} from "../../../lib/factory/factory";
import * as L from "./layout";
import { FAULT_COLOR, createHeatWaveGeometry } from "./stationFx";

export type Theme = "light" | "dark";
export type Vec3 = readonly [number, number, number];
export type PartSpec = readonly [
  "b" | "c",
  0 | 1 | 2,
  Vec3,
  Vec3,
  Vec3?,
  number?,
];

export const PALETTE = {
  light: {
    body: "#ffffff",
    secondary: "#e3e3e0",
    edge: "#111111",
    pole: "#2f2f2f",
  },
  dark: {
    body: "#2a2a2a",
    secondary: "#222222",
    edge: "#a3a3a0",
    pole: "#8a8a86",
  },
} as const;

export const ROT_X_90: Vec3 = [Math.PI / 2, 0, 0];
export const ROT_NEG_90: Vec3 = [-Math.PI / 2, 0, 0];
const PASS_BED: PartSpec = ["b", 1, [1.4, 0.12, 0.66], [0, 0.46, 0]];
const PEDESTAL: PartSpec = ["b", 0, [1.16, 0.4, 0.58], [0, 0.2, 0]];
export const LIGHT_Y = [0.045, 0.14, 0.235] as const;
export const IDX = [0, 1, 2] as const;

export const ENTRY_BELT_PARTS: readonly PartSpec[] = [
  ["b", 1, [L.ENTRY_BELT_LENGTH, 0.12, 0.66], [0, 0.46, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [-0.42, 0.2, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [0.42, 0.2, 0]],
];

export const CONVEYOR_PARTS: readonly PartSpec[] = [
  ["b", 1, [L.CONVEYOR_LENGTH, 0.12, 0.66], [0, 0.46, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [-0.65, 0.2, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [0.65, 0.2, 0]],
];

export const OUTFEED_BELT_PARTS: readonly PartSpec[] = [
  ["b", 1, [L.BOX_BELT_LENGTH, 0.12, 0.66], [0, 0.46, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [-0.54, 0.2, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [0.54, 0.2, 0]],
  ["c", 2, [0.03, 0.62, 8], [-0.6, 0.52, 0], ROT_X_90, 90],
  ["c", 2, [0.03, 0.62, 8], [-0.3, 0.52, 0], ROT_X_90, 90],
  ["c", 2, [0.03, 0.62, 8], [0, 0.52, 0], ROT_X_90, 90],
  ["c", 2, [0.03, 0.62, 8], [0.3, 0.52, 0], ROT_X_90, 90],
  ["c", 2, [0.03, 0.62, 8], [0.6, 0.52, 0], ROT_X_90, 90],
];

export const STATION_PARTS: Record<StationId, readonly PartSpec[]> = {
  filler: [
    PASS_BED,
    PEDESTAL,
    ["b", 0, [1.25, 1.45, 0.42], [0, 0.725, -0.44]],
    ["b", 0, [1.25, 0.26, 0.92], [0, 1.32, -0.19]],
    ["c", 1, [0.4, 0.68, 12], [0.06, 1.79, -0.16], undefined, 40],
    ["c", 1, [0.035, 0.22, 8], [-0.36, 1.08, 0], undefined, 40],
    ["c", 1, [0.035, 0.22, 8], [-0.12, 1.08, 0], undefined, 40],
    ["c", 1, [0.035, 0.22, 8], [0.12, 1.08, 0], undefined, 40],
    ["c", 1, [0.035, 0.22, 8], [0.36, 1.08, 0], undefined, 40],
  ],
  capper: [
    PASS_BED,
    PEDESTAL,
    ["b", 0, [1.15, 1.5, 0.44], [0, 0.75, -0.44]],
    ["b", 0, [0.68, 0.22, 0.88], [0, 1.39, -0.2]],
  ],
  inspection: [
    PASS_BED,
    PEDESTAL,
    ["b", 0, [1.16, 0.74, 0.1], [0, 0.89, -0.34]],
    ["b", 0, [1.16, 0.1, 0.78], [0, 1.26, 0]],
    ["b", 0, [0.16, 0.7, 0.1], [-0.5, 0.87, 0.34]],
    ["b", 0, [0.16, 0.7, 0.1], [0.5, 0.87, 0.34]],
    ["b", 0, [0.84, 0.18, 0.1], [0, 1.13, 0.34]],
    ["b", 1, [0.42, 0.28, 0.34], [0.06, 1.45, 0]],
    ["c", 0, [0.08, 0.14, 10], [0.06, 1.45, 0.2], ROT_X_90, 40],
    ["b", 1, [0.5, 0.48, 0.44], [0.1, 0.24, 0.72]],
    ["b", 0, [0.56, 0.06, 0.5], [0.1, 0.49, 0.72]],
  ],
  packer: [
    ["b", 1, [0.7, 0.12, 0.66], [-0.35, 0.46, 0]],
    ["b", 0, [0.1, 0.4, 0.56], [-0.58, 0.2, 0]],
    ["b", 0, [1.28, 1.56, 1.06], [0.12, 0.78, -0.04]],
    ["b", 1, [0.12, 0.56, 0.62], [-0.53, 0.74, 0]],
    ["b", 1, [0.9, 0.2, 0.8], [0.12, 1.66, -0.04]],
  ],
  palletizer: [["b", 1, [0.8, 0.16, 0.8], [0, 0.08, 0]]],
};

export const CAPPER_HEAD: readonly PartSpec[] = [
  ["c", 1, [0.06, 0.22, 8], [0, 0.08, 0], undefined, 40],
  ["c", 1, [0.16, 0.14, 6], [0, -0.05, 0]],
  ["b", 0, [0.38, 0.05, 0.06], [0, -0.05, 0]],
];

export const LIGHT_MOUNT: Record<StationId, { pos: Vec3; h: number }> = {
  filler: { pos: [-0.5, 1.45, -0.48], h: 0.5 },
  capper: { pos: [-0.44, 1.5, -0.48], h: 0.5 },
  inspection: { pos: [-0.44, 1.31, -0.26], h: 0.5 },
  packer: { pos: [-0.36, 1.56, -0.42], h: 0.5 },
  palletizer: { pos: [0.33, 0.16, -0.33], h: 0.5 },
};

/** Create shared geometries, stack light materials, and selection ring material. */
export function createStationShared() {
  const map = new Map<string, THREE.BufferGeometry>();
  const geom = (k: "b" | "c", d: Vec3) => {
    const key = `${k}:${d.join(":")}`;
    let g = map.get(key);
    if (!g) {
      g =
        k === "b"
          ? new THREE.BoxGeometry(...d)
          : new THREE.CylinderGeometry(d[0], d[0], d[1], d[2]);
      map.set(key, g);
    }
    return g;
  };
  const seg = geom("c", [0.065, 0.09, 10]);
  const cap = geom("c", [0.07, 0.03, 10]);
  const pole = geom("c", [0.025, 0.5, 8]);
  const ring = new THREE.RingGeometry(1.02, 1.1, 32);
  const heatGeo = createHeatWaveGeometry();
  map.set("ring", ring);
  map.set("heat", heatGeo);
  const lm = (c: string, lit = false) =>
    new THREE.MeshStandardMaterial({
      color: c,
      emissive: lit ? c : "#000000",
      emissiveIntensity: lit ? 0.9 : 0,
      roughness: lit ? 0.35 : 0.65,
    });
  const segMats = [
    [lm("#22c55e", true), lm("#1c4a2d")],
    [lm("#f59e0b", true), lm("#5c4212")],
    [lm("#ef4444", true), lm("#5c2020")],
  ] as const;
  const ringMat = new THREE.MeshBasicMaterial({
    color: "#f2c200",
    side: THREE.DoubleSide,
  });
  const hoverRingMat = new THREE.MeshBasicMaterial({
    color: "#f2c200",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const heatInitMat = new THREE.LineBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const dispose = () => {
    map.forEach((g) => g.dispose());
    ringMat.dispose();
    hoverRingMat.dispose();
    heatInitMat.dispose();
    segMats.flat().forEach((m) => m.dispose());
  };
  return {
    geom,
    seg,
    cap,
    pole,
    ring,
    heatGeo,
    heatInitMat,
    segMats,
    ringMat,
    hoverRingMat,
    dispose,
  };
}

export type StationShared = ReturnType<typeof createStationShared>;

/** Create theme-dependent machine, conveyor, edge, and heat-line materials. */
export function createStationMats(theme: Theme) {
  const p = PALETTE[theme];
  const m = (c: string, r = 0.85, ml = 0.04) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: ml });
  const bodyById = Object.fromEntries(
    STATION_IDS.map((id) => [id, m(p.body)]),
  ) as Record<StationId, THREE.MeshStandardMaterial>;
  const conveyorBody = m(p.body);
  const secondary = m(p.secondary);
  const pole = m(p.pole, 0.75, 0.08);
  const edgeMat = m(p.edge, 0.7, 0.1);
  const heat = IDX.map(
    () =>
      new THREE.LineBasicMaterial({
        color: p.edge,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
  ) as [
    THREE.LineBasicMaterial,
    THREE.LineBasicMaterial,
    THREE.LineBasicMaterial,
  ];
  const all: THREE.Material[] = [
    conveyorBody,
    secondary,
    pole,
    edgeMat,
    ...Object.values(bodyById),
    ...heat,
  ];
  return {
    bodyById,
    conveyorBody,
    secondary,
    pole,
    edgeMat,
    heat,
    baseColor: new THREE.Color(p.body),
    faultColor: new THREE.Color(FAULT_COLOR[theme]),
    edge: p.edge,
    all,
  };
}

export type StationMats = ReturnType<typeof createStationMats>;

export function paintLight(
  grp: THREE.Group | null | undefined,
  segMats: StationShared["segMats"],
  k: 0 | 1 | 2,
  on: 0 | 1,
) {
  const m = grp?.children[k + 1];
  if (m instanceof THREE.Mesh) m.material = segMats[k][on];
}

export function lightMode(
  st: FactoryState["stations"][number],
): [0 | 1 | 2, boolean] {
  if (st.stopReason === "repair") return [1, true];
  if (st.stopReason === "jam" || st.stopReason === "tripped") return [2, true];
  if (st.flow === "stopped" || st.status === "faulty") return [2, false];
  return [st.status === "drifting" ? 1 : 0, false];
}

/** Track touch long-press timers and suppress the click emitted after a long-press. */
export function createLongPress(slopPx: number, delayMs: number) {
  let timer: number | null = null;
  let cleanup: (() => void) | null = null;
  let suppressClick = false;
  let longPressedAt = 0;

  const clear = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    cleanup?.();
    cleanup = null;
  };

  return {
    clear,
    consumeSuppressedClick: () => {
      if (!suppressClick) return false;
      suppressClick = false;
      return true;
    },
    startTouch: (
      pointerType: string,
      pointerId: number,
      sx: number,
      sy: number,
      onOpen: () => void,
    ) => {
      suppressClick = false;
      if (pointerType !== "touch") return;
      clear();
      const onMove = (ev: PointerEvent) => {
        if (
          ev.pointerId === pointerId &&
          Math.hypot(ev.clientX - sx, ev.clientY - sy) >= slopPx
        ) {
          clear();
        }
      };
      const onEnd = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) clear();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
      };
      timer = window.setTimeout(() => {
        clear();
        suppressClick = true;
        longPressedAt = Date.now();
        onOpen();
      }, delayMs);
    },
    handleContextMenu: (delta: number, onOpen: () => void) => {
      clear();
      if (Date.now() - longPressedAt < 700) return;
      if (delta <= slopPx) {
        suppressClick = true;
        onOpen();
      }
    },
  };
}
