"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  PALLET_CAPACITY,
  PALLET_SWAP_TICKS,
  TICK_SECONDS,
  type FactoryState,
} from "../../../lib/factory/factory";
import * as L from "./layout";
import { PALETTE, type Theme } from "./stationSpecs";

export const FORKLIFT_AT_X = L.PALLET_X + 1.15;
export const FORKLIFT_HOME_X = 16.5;
export const FORKLIFT_OUT_X = 18.0;
export const FORKLIFT_CYCLE_SECONDS = PALLET_SWAP_TICKS * TICK_SECONDS;

const { PI } = Math;
const NOOP: THREE.Object3D["raycast"] = () => {};
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const ease = (k: number) => {
  const t = clamp(k, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type ForkliftPose = {
  visible: boolean;
  x: number;
  lift: number;
  palletX: number;
  palletY: number;
  palletFull: boolean;
};

/** Compute forklift and pallet transforms along the 8 s swap timeline. */
export function forkliftPose(
  elapsedSeconds: number,
  active: boolean,
  out: ForkliftPose = {
    visible: false,
    x: FORKLIFT_HOME_X,
    lift: 0,
    palletX: L.PALLET_X,
    palletY: 0,
    palletFull: false,
  },
): ForkliftPose {
  if (!active) {
    out.visible = out.palletFull = false;
    out.x = FORKLIFT_HOME_X;
    out.palletX = L.PALLET_X;
    out.lift = out.palletY = 0;
    return out;
  }
  const t = clamp(elapsedSeconds, 0, FORKLIFT_CYCLE_SECONDS);
  const forkSpan = FORKLIFT_AT_X - L.PALLET_X;
  out.visible = true;
  out.palletFull = t < 4.6;
  if (t < 2.0) {
    out.x = lerp(FORKLIFT_HOME_X, FORKLIFT_AT_X, ease(t / 2.0));
    out.lift = 0;
  } else if (t < 2.8) {
    out.x = FORKLIFT_AT_X;
    out.lift = ease((t - 2.0) / 0.8) * 0.18;
  } else if (t < 4.6) {
    out.x = lerp(FORKLIFT_AT_X, FORKLIFT_OUT_X, ease((t - 2.8) / 1.8));
    out.lift = 0.18;
  } else if (t < 6.2) {
    out.x = lerp(FORKLIFT_OUT_X, FORKLIFT_AT_X, ease((t - 4.6) / 1.6));
    out.lift = 0.18;
  } else if (t < 6.8) {
    out.x = FORKLIFT_AT_X;
    out.lift = (1 - ease((t - 6.2) / 0.6)) * 0.18;
  } else {
    out.x = lerp(FORKLIFT_AT_X, FORKLIFT_HOME_X, ease((t - 6.8) / 1.2));
    out.lift = 0;
  }
  out.palletX = t >= 2.8 && t < 6.2 ? out.x - forkSpan : L.PALLET_X;
  out.palletY = t >= 2.0 && t < 6.8 ? out.lift : 0;
  return out;
}

const DRIVER_PALETTE = {
  light: { floor: "#f4f4f2", edge: "#111111" },
  dark: { floor: "#181818", edge: "#a3a3a0" },
} as const;

type Slot = "body" | "secondary" | "pole" | "flat" | "hull" | "ink";

function createForkliftMats(theme: Theme) {
  const p = PALETTE[theme];
  const dp = DRIVER_PALETTE[theme];
  const std = (c: string, r = 0.85, ml = 0.04) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: ml });
  const mats = {
    body: std(p.body),
    secondary: std(p.secondary),
    pole: std(p.pole, 0.75, 0.08),
    edge: new THREE.LineBasicMaterial({ color: p.edge }),
    flat: new THREE.MeshBasicMaterial({ color: dp.floor }),
    hull: new THREE.MeshBasicMaterial({ color: dp.edge, side: THREE.BackSide }),
    ink: new THREE.MeshBasicMaterial({ color: dp.edge }),
  };
  return {
    ...mats,
    dispose: () => Object.values(mats).forEach((m) => m.dispose()),
  };
}

type ForkliftMats = ReturnType<typeof createForkliftMats>;

function buildForkliftRig() {
  const root = new THREE.Group();
  const pallet = new THREE.Group();
  const fl = new THREE.Group();
  const car = new THREE.Group();
  root.add(pallet, fl);

  const geos: THREE.BufferGeometry[] = [];
  const slots: Array<readonly [THREE.Mesh, Slot]> = [];
  const edges: THREE.LineSegments[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const box = (w: number, h: number, d: number) =>
    track(new THREE.BoxGeometry(w, h, d));
  const cyl = (r: number, h: number, seg = 16) =>
    track(new THREE.CylinderGeometry(r, r, h, seg));
  const add = (
    g: THREE.BufferGeometry,
    slot: Slot,
    pos: readonly [number, number, number],
    parent: THREE.Object3D,
    withEdge = false,
  ) => {
    const m = new THREE.Mesh(g);
    m.position.set(pos[0], pos[1], pos[2]);
    if (withEdge) {
      const e = new THREE.LineSegments(track(new THREE.EdgesGeometry(g, 25)));
      m.add(e);
      edges.push(e);
    }
    slots.push([m, slot]);
    parent.add(m);
    return m;
  };

  add(box(0.9, 0.06, 0.8), "secondary", [0, 0.13, 0], pallet, true);
  const runnerGeo = box(0.9, 0.1, 0.1);
  for (const z of [-0.32, 0, 0.32])
    add(runnerGeo, "secondary", [0, 0.05, z], pallet, true);

  const cartonGeo = box(L.BOX_WIDTH, L.BOX_HEIGHT, L.BOX_DEPTH);
  const tapeGeo = box(0.08, 0.005, L.BOX_DEPTH + 0.002);
  const stackBoxes = Array.from({ length: PALLET_CAPACITY }, (_, k) => {
    const g = new THREE.Group();
    g.position.set(0, L.PALLET_TOP_Y + L.BOX_HEIGHT / 2 + k * L.BOX_HEIGHT, 0);
    add(cartonGeo, "secondary", [0, 0, 0], g, true);
    add(tapeGeo, "pole", [0, L.BOX_HEIGHT / 2 + 0.002, 0], g);
    g.visible = false;
    pallet.add(g);
    return g;
  });

  add(box(1.0, 0.34, 0.72), "body", [0.15, 0.32, 0], fl, true);
  add(box(0.32, 0.5, 0.72), "body", [0.6, 0.4, 0], fl, true);
  const wheelGeo = cyl(0.15, 0.1);
  for (const x of [-0.25, 0.5])
    for (const z of [-0.38, 0.38])
      add(wheelGeo, "secondary", [x, 0.15, z], fl, true).rotation.x = PI / 2;
  const postGeo = box(0.04, 0.75, 0.04);
  for (const x of [-0.2, 0.45])
    for (const z of [-0.3, 0.3]) add(postGeo, "pole", [x, 0.86, z], fl, true);
  add(box(0.75, 0.04, 0.68), "body", [0.12, 1.24, 0], fl, true);

  const driver = new THREE.Group();
  driver.position.set(0.15, 0.68, 0);
  fl.add(driver);
  const sph = (r: number, slot: Slot, y: number, hat = false) => {
    const g = hat
      ? new THREE.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2)
      : new THREE.SphereGeometry(r, 24, 16);
    add(track(g), slot, [0, y, 0], driver);
  };
  sph(0.17, "flat", 0);
  sph(0.185, "hull", 0);
  sph(0.19, "flat", 0.04, true);
  sph(0.2, "hull", 0.04, true);
  const eyeGeo = track(new THREE.SphereGeometry(0.018, 8, 6));
  for (const z of [-0.06, 0.06]) add(eyeGeo, "ink", [-0.165, 0, z], driver);

  const mastGeo = box(0.05, 1.35, 0.06);
  for (const z of [-0.28, 0.28])
    add(mastGeo, "pole", [-0.42, 0.72, z], fl, true);

  car.position.set(-0.46, 0, 0);
  fl.add(car);
  add(box(0.04, 0.4, 0.62), "secondary", [0, 0.25, 0], car, true);
  const forkGeo = box(0.85, 0.035, 0.09);
  for (const z of [-0.2, 0.2])
    add(forkGeo, "secondary", [-0.43, 0.06, z], car, true);

  root.traverse((o) => {
    o.raycast = NOOP;
  });
  return {
    root,
    applyMats: (mats: ForkliftMats) => {
      for (const [m, slot] of slots) m.material = mats[slot];
      for (const e of edges) e.material = mats.edge;
    },
    applyPose: (pose: ForkliftPose, count: number) => {
      fl.visible = pose.visible;
      fl.position.x = pose.x;
      car.position.y = pose.lift;
      pallet.position.set(pose.palletX, pose.palletY, 0);
      for (let k = 0; k < stackBoxes.length; k++) {
        const b = stackBoxes[k];
        if (b) b.visible = k < count;
      }
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

type ForkliftRig = ReturnType<typeof buildForkliftRig>;
const TMP_POSE: ForkliftPose = {
  visible: false,
  x: FORKLIFT_HOME_X,
  lift: 0,
  palletX: L.PALLET_X,
  palletY: 0,
  palletFull: false,
};

function syncForklift(
  rig: ForkliftRig,
  state: FactoryState,
  t: number,
  active: boolean,
  placedBoxRef: RefObject<boolean>,
) {
  const pose = forkliftPose(t, active, TMP_POSE);
  const count = active
    ? pose.palletFull
      ? PALLET_CAPACITY
      : 0
    : Math.min(
        PALLET_CAPACITY,
        state.palletBoxes + (placedBoxRef.current ? 1 : 0),
      );
  rig.applyPose(pose, count);
}

/** Pallet beside the robot palletizer and animated forklift performing 8 s swaps. */
export function Forklift({
  state,
  paused,
  reduced = false,
  theme,
  placedBoxRef,
}: {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  theme: Theme;
  placedBoxRef: RefObject<boolean>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const rig = useMemo(() => buildForkliftRig(), []);
  const mats = useMemo(() => createForkliftMats(theme), [theme]);
  const animRef = useRef({
    startT: 0,
    targetT: 0,
    curT: 0,
    elapsed: TICK_SECONDS,
    syncedLeft: 0,
    syncedTick: -1,
  });

  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => () => mats.dispose(), [mats]);

  useEffect(() => {
    rig.applyMats(mats);
    const left = state.palletSwapTicksLeft;
    const active = left > 0;
    const simT = active ? (PALLET_SWAP_TICKS - left) * TICK_SECONDS : 0;
    const anim = animRef.current;

    if (paused || reduced || anim.syncedTick < 0 || !active) {
      anim.startT = anim.targetT = anim.curT = simT;
      anim.elapsed = TICK_SECONDS;
      anim.syncedLeft = left;
      anim.syncedTick = state.tick;
      syncForklift(rig, state, simT, active, placedBoxRef);
      invalidate();
      return;
    }
    if (anim.syncedTick !== state.tick) {
      anim.syncedTick = state.tick;
      anim.startT = left > anim.syncedLeft ? 0 : anim.curT;
      anim.targetT = (PALLET_SWAP_TICKS - left + 1) * TICK_SECONDS;
      anim.elapsed = 0;
      anim.syncedLeft = left;
    }
  }, [state, paused, reduced, mats, rig, invalidate, placedBoxRef]);

  useFrame((_, delta) => {
    if (paused || reduced) return;
    const active = state.palletSwapTicksLeft > 0;
    const anim = animRef.current;
    if (active) {
      anim.elapsed = Math.min(
        TICK_SECONDS,
        anim.elapsed + Math.min(delta, 0.1),
      );
      anim.curT = lerp(anim.startT, anim.targetT, anim.elapsed / TICK_SECONDS);
    }
    syncForklift(rig, state, anim.curT, active, placedBoxRef);
  });

  return <primitive object={rig.root} dispose={null} />;
}
