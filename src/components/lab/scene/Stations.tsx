"use client";

import { Edges } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Fragment, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FactoryState, StationId } from "../../../lib/factory/factory";
import * as L from "./layout";

type Theme = "light" | "dark";
type Vec3 = readonly [number, number, number];
type PartSpec = readonly ["b" | "c", 0 | 1, Vec3, Vec3, Vec3?, number?];

const PALETTE = {
  light: { body: "#ffffff", secondary: "#e3e3e0", edge: "#111111" },
  dark: { body: "#2a2a2a", secondary: "#222222", edge: "#a3a3a0" },
} as const;
const ROT_X_90: Vec3 = [Math.PI / 2, 0, 0];
const ROT_NEG_90: Vec3 = [-Math.PI / 2, 0, 0];
const CASE: Vec3 = [0.58, 0.26, 0.54];
const PASS_BED: PartSpec = ["b", 1, [1.4, 0.12, 0.66], [0, 0.46, 0]];
const PEDESTAL: PartSpec = ["b", 0, [1.16, 0.4, 0.58], [0, 0.2, 0]];
const LIGHT_Y = [0.045, 0.14, 0.235] as const;
const IDX = [0, 1, 2] as const;

const CONVEYOR_PARTS: readonly PartSpec[] = [
  ["b", 1, [L.CONVEYOR_LENGTH, 0.12, 0.66], [0, 0.46, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [-0.65, 0.2, 0]],
  ["b", 0, [0.1, 0.4, 0.56], [0.65, 0.2, 0]],
];

const STATION_PARTS: Record<StationId, readonly PartSpec[]> = {
  infeed: [
    ["b", 1, [1.7, 0.12, 0.74], [0, 0.42, 0]],
    ["b", 0, [0.12, 0.36, 0.64], [-0.65, 0.18, 0]],
    ["b", 0, [0.12, 0.36, 0.64], [0.65, 0.18, 0]],
    ["b", 0, [1.66, 0.08, 0.05], [0, 0.56, 0.36]],
    ["b", 0, [1.66, 0.08, 0.05], [0, 0.56, -0.36]],
    ["c", 0, [0.055, 0.66, 10], [-0.6, 0.47, 0], ROT_X_90, 40],
    ["c", 0, [0.055, 0.66, 10], [-0.3, 0.47, 0], ROT_X_90, 40],
    ["c", 0, [0.055, 0.66, 10], [0, 0.47, 0], ROT_X_90, 40],
    ["c", 0, [0.055, 0.66, 10], [0.3, 0.47, 0], ROT_X_90, 40],
    ["c", 0, [0.055, 0.66, 10], [0.6, 0.47, 0], ROT_X_90, 40],
  ],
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
    ["b", 1, [0.72, 0.06, 0.68], [1.18, 0.03, 0]],
  ],
};

const CAPPER_HEAD: readonly PartSpec[] = [
  ["c", 1, [0.06, 0.22, 8], [0, 0.08, 0], undefined, 40],
  ["c", 1, [0.16, 0.14, 6], [0, -0.05, 0]],
  ["b", 0, [0.38, 0.05, 0.06], [0, -0.05, 0]],
];

const LIGHT_MOUNT: Record<StationId, { pos: Vec3; h: number }> = {
  infeed: { pos: [-0.68, 0.48, -0.36], h: 0.95 },
  filler: { pos: [-0.5, 1.45, -0.48], h: 0.5 },
  capper: { pos: [-0.44, 1.5, -0.48], h: 0.5 },
  inspection: { pos: [-0.44, 1.31, -0.26], h: 0.5 },
  packer: { pos: [-0.36, 1.56, -0.42], h: 0.5 },
};

function createShared() {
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
  const poleS = geom("c", [0.025, 0.5, 8]);
  const poleL = geom("c", [0.025, 0.95, 8]);
  const ring = new THREE.RingGeometry(1.02, 1.1, 32);
  map.set("ring", ring);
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
  const dispose = () => {
    map.forEach((g) => g.dispose());
    ringMat.dispose();
    segMats.flat().forEach((m) => m.dispose());
  };
  return { geom, seg, cap, poleS, poleL, ring, segMats, ringMat, dispose };
}

function paintLight(
  grp: THREE.Group | null | undefined,
  segMats: ReturnType<typeof createShared>["segMats"],
  k: 0 | 1 | 2,
  on: 0 | 1,
) {
  const m = grp?.children[k + 1];
  if (m instanceof THREE.Mesh) m.material = segMats[k][on];
}

function lightMode(st: FactoryState["stations"][number]): [0 | 1 | 2, boolean] {
  if (st.stopReason === "repair") return [1, true];
  if (st.stopReason === "jam" || st.stopReason === "tripped") return [2, true];
  if (st.flow === "stopped" || st.status === "faulty") return [2, false];
  return [st.status === "drifting" ? 1 : 0, false];
}

type Props = {
  state: FactoryState;
  paused: boolean;
  selectedId: StationId | null;
  theme: Theme;
  onSelect?: (id: StationId) => void;
};

/** Pixels the pointer may travel between down and up and still count as a click, not an orbit drag. */
const CLICK_SLOP = 5;

/** Five bottling stations, connecting conveyors, stack lights, and selection ring. */
export function Stations({
  state,
  paused,
  selectedId,
  theme,
  onSelect,
}: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const canvasEl = useThree((s) => s.gl.domElement);
  const pick = (id: StationId) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta <= CLICK_SLOP) onSelect?.(id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      canvasEl.style.cursor = "pointer";
    },
    onPointerOut: () => {
      canvasEl.style.cursor = "";
    },
  });
  const sh = useMemo(() => createShared(), []);
  const mats = useMemo(() => {
    const p = PALETTE[theme];
    const m = (c: string, r = 0.85, ml = 0.04) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: ml });
    return {
      all: [m(p.body), m(p.secondary), m(p.edge, 0.7, 0.1)] as const,
      edge: p.edge,
    };
  }, [theme]);
  const capperRef = useRef<THREE.Group>(null);
  const stackRefs = useRef<Record<string, THREE.Group | null>>({});
  const simRef = useRef({ state, paused });

  useEffect(() => () => sh.dispose(), [sh]);
  useEffect(() => () => mats.all.forEach((m) => m.dispose()), [mats]);

  useEffect(() => {
    simRef.current = { state, paused };
    for (const st of state.stations) {
      const grp = stackRefs.current[st.spec.id];
      if (!grp) continue;
      const [idx, blink] = lightMode(st);
      for (const k of IDX) {
        if (k === idx && blink && !paused) continue;
        paintLight(grp, sh.segMats, k, idx === k ? 0 : 1);
      }
    }
    invalidate();
  }, [state, paused, selectedId, sh, invalidate]);

  useFrame(({ clock }, delta) => {
    const { state: s, paused: p } = simRef.current;
    if (p) return;
    const on = clock.elapsedTime % 1 < 0.5 ? 0 : 1;
    for (const st of s.stations) {
      if (st.spec.id === "capper" && st.flow === "running" && capperRef.current)
        capperRef.current.rotation.y += Math.min(delta, 0.1) * 6;
      const [idx, blink] = lightMode(st);
      if (blink) paintLight(stackRefs.current[st.spec.id], sh.segMats, idx, on);
    }
  });

  const parts = (specs: readonly PartSpec[]) =>
    specs.map(([k, r, d, pos, rot, thr = 15], i) => (
      <mesh
        key={i}
        geometry={sh.geom(k, d)}
        material={mats.all[r]}
        position={pos}
        rotation={rot}
      >
        <Edges color={mats.edge} threshold={thr} />
      </mesh>
    ));

  const stack = (id: StationId) => {
    const { pos, h } = LIGHT_MOUNT[id];
    const gPole = h > 0.7 ? sh.poleL : sh.poleS;
    const pm = mats.all[2];
    return (
      <group position={pos} ref={(g) => void (stackRefs.current[id] = g)}>
        <mesh geometry={gPole} material={pm} position={[0, h / 2, 0]} />
        {IDX.map((k) => (
          <mesh
            key={k}
            geometry={sh.seg}
            material={sh.segMats[k][1]}
            position={[0, h + LIGHT_Y[k], 0]}
          />
        ))}
        <mesh geometry={sh.cap} material={pm} position={[0, h + 0.295, 0]} />
      </group>
    );
  };

  const selIdx = state.stations.findIndex((s) => s.spec.id === selectedId);
  const cases = Array.from(
    { length: L.caseStackCount(state.packed) },
    (_, k): PartSpec => ["b", 0, CASE, [1.18, 0.19 + k * 0.26, 0]],
  );

  return (
    <group>
      {state.stations.map(({ spec: { id } }, i) => (
        <Fragment key={id}>
          {i < state.stations.length - 1 && (
            <group position={[L.conveyorSegment(i).centerX, 0, 0]}>
              {parts(CONVEYOR_PARTS)}
            </group>
          )}
          <group position={[L.stationX(i), 0, 0]} {...pick(id)}>
            {parts(STATION_PARTS[id])}
            {id === "capper" && (
              <group ref={capperRef} position={[0, 1.12, 0]}>
                {parts(CAPPER_HEAD)}
              </group>
            )}
            {id === "packer" && parts(cases)}
            {stack(id)}
          </group>
        </Fragment>
      ))}
      {selIdx >= 0 && (
        <mesh
          geometry={sh.ring}
          material={sh.ringMat}
          position={[L.stationX(selIdx), 0.006, 0]}
          rotation={ROT_NEG_90}
        />
      )}
    </group>
  );
}
