"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  BOX_BUFFER_CAPACITY,
  BOX_BUFFER_INDEX,
  TICK_SECONDS,
  type FactoryState,
  type StationState,
} from "../../../lib/factory/factory";
import * as L from "./layout";
import type { StationMats } from "./stationSpecs";

export const PICK_PROGRESS = 0.34;
export const PLACE_PROGRESS = 0.78;
export const ROBOT_SH_Y = 0.95;
export const ROBOT_L1 = 1.0;
export const ROBOT_L2 = 0.95;
export const REACH_PICK = L.stationXById("palletizer") - L.BOX_PICK_X;
export const REACH_PLACE = L.PALLET_OFFSET_X;
export const PICK_H = L.BOX_BELT_TOP_Y + L.BOX_HEIGHT + 0.02 - ROBOT_SH_Y;
export const HOME_POSE = [Math.PI / 2, 0.9, 0.3] as const;

const { PI, sin, cos, acos, atan2, hypot } = Math;
const NOOP: THREE.Object3D["raycast"] = () => {};
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type ArmAngles = { upZ: number; foreZ: number; wristZ: number };
export type PoseTarget = ArmAngles & { yaw: number };

/** Pad height relative to the shoulder for placing the `n`-th box on the pallet. */
export function placeH(n: number): number {
  return L.PALLET_TOP_Y + (n + 1) * L.BOX_HEIGHT + 0.02 - ROBOT_SH_Y;
}

/** Solve two-link elbow-up IK for reach `r` and pad height `h` relative to the shoulder. */
export function solveArm(r: number, h: number, out: ArmAngles): ArmAngles {
  const dy = h + 0.2;
  const d = clamp(hypot(r, dy), 0.2, ROBOT_L1 + ROBOT_L2 - 0.001);
  const c2 =
    (d * d - ROBOT_L1 * ROBOT_L1 - ROBOT_L2 * ROBOT_L2) /
    (2 * ROBOT_L1 * ROBOT_L2);
  const a2 = acos(clamp(c2, -1, 1));
  const a1 =
    atan2(dy, r) + atan2(ROBOT_L2 * sin(a2), ROBOT_L1 + ROBOT_L2 * cos(a2));
  out.upZ = a1;
  out.foreZ = -a2;
  out.wristZ = a2 - a1;
  return out;
}

const TMP_ANGLES: ArmAngles = { upZ: 0, foreZ: 0, wristZ: 0 };
const TMP_POSE: PoseTarget = { yaw: 0, upZ: 0, foreZ: 0, wristZ: 0 };
type KeyRow = [number, number, number, number];
const [PK, PL] = [PICK_PROGRESS, PLACE_PROGRESS];
const KF: readonly KeyRow[] = [
  [0, HOME_POSE[0], HOME_POSE[1], HOME_POSE[2]],
  [0.25, PI, REACH_PICK, PICK_H + 0.35],
  [PK, PI, REACH_PICK, PICK_H],
  [0.44, PI, REACH_PICK, PICK_H + 0.4],
  [0.69, 0, REACH_PLACE, 0],
  [PL, 0, REACH_PLACE, 0],
  [0.875, 0, REACH_PLACE, 0],
  [1, HOME_POSE[0], HOME_POSE[1], HOME_POSE[2]],
];
const FALLBACK_ROW: KeyRow = [0, HOME_POSE[0], HOME_POSE[1], HOME_POSE[2]];

/** Compute robot joint angles from normalized cycle progress [0, 1] and stack count. */
export function robotPose(
  progress: number,
  stackCount: number,
  out: PoseTarget = { yaw: 0, upZ: 0, foreZ: 0, wristZ: 0 },
): PoseTarget {
  const p = clamp(progress, 0, 1);
  const place = placeH(stackCount);
  if (KF[4]) KF[4][3] = place + 0.35;
  if (KF[5]) KF[5][3] = place;
  if (KF[6]) KF[6][3] = place + 0.35;
  let i = 0;
  while (i < KF.length - 2 && p > (KF[i + 1]?.[0] ?? 1)) i++;
  const a = KF[i] ?? FALLBACK_ROW;
  const b = KF[i + 1] ?? FALLBACK_ROW;
  const s = ease(clamp((p - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1));
  solveArm(lerp(a[2], b[2], s), lerp(a[3], b[3], s), TMP_ANGLES);
  out.yaw = lerp(a[1], b[1], s);
  out.upZ = TMP_ANGLES.upZ;
  out.foreZ = TMP_ANGLES.foreZ;
  out.wristZ = TMP_ANGLES.wristZ;
  return out;
}

type Slot = "body" | "secondary" | "pole";

function buildRobotRig() {
  const [arm, queue] = [new THREE.Group(), new THREE.Group()];
  const geos: THREE.BufferGeometry[] = [];
  const slots: Array<readonly [THREE.Mesh, Slot]> = [];
  const edges: THREE.LineSegments[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const box = (w: number, h: number, d: number) =>
    track(new THREE.BoxGeometry(w, h, d));
  const cyl = (r: number, h: number, seg = 20) =>
    track(new THREE.CylinderGeometry(r, r, h, seg));
  const grp = (parent: THREE.Object3D, x = 0, y = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    parent.add(g);
    return g;
  };
  const part = (
    g: THREE.BufferGeometry,
    slot: Slot,
    x: number,
    y: number,
    p: THREE.Object3D,
  ) => {
    const m = new THREE.Mesh(g);
    m.position.set(x, y, 0);
    const e = new THREE.LineSegments(track(new THREE.EdgesGeometry(g, 25)));
    e.raycast = NOOP;
    m.add(e);
    slots.push([m, slot]);
    edges.push(e);
    p.add(m);
    return m;
  };

  part(cyl(0.26, 0.5), "body", 0, 0.41, arm);
  const yaw = grp(arm, 0, 0.66);
  part(cyl(0.3, 0.08), "secondary", 0, 0.04, yaw);
  part(box(0.34, 0.3, 0.3), "body", 0, 0.23, yaw);
  const sh = grp(yaw, 0, ROBOT_SH_Y - 0.66);
  part(cyl(0.11, 0.38), "secondary", 0, 0, sh).rotation.x = PI / 2;
  const up = grp(sh);
  part(box(ROBOT_L1, 0.16, 0.18), "body", ROBOT_L1 / 2, 0, up);
  const el = grp(up, ROBOT_L1);
  part(cyl(0.09, 0.3), "secondary", 0, 0, el).rotation.x = PI / 2;
  const fore = grp(el);
  part(box(ROBOT_L2, 0.12, 0.14), "body", ROBOT_L2 / 2, 0, fore);
  const wr = grp(fore, ROBOT_L2);
  part(cyl(0.05, 0.18, 16), "secondary", 0, -0.09, wr);
  const pad = grp(wr, 0, -0.2);
  part(box(0.34, 0.04, 0.3), "secondary", 0, 0, pad);

  const cartonGeo = box(L.BOX_WIDTH, L.BOX_HEIGHT, L.BOX_DEPTH);
  const tapeGeo = box(0.08, 0.005, L.BOX_DEPTH + 0.002);
  const makeBox = (parent: THREE.Object3D, x: number, y: number) => {
    const g = grp(parent, x, y);
    part(cartonGeo, "secondary", 0, 0, g).raycast = NOOP;
    const tape = new THREE.Mesh(tapeGeo);
    tape.position.set(0, L.BOX_HEIGHT / 2 + 0.002, 0);
    tape.raycast = NOOP;
    slots.push([tape, "pole"]);
    g.add(tape);
    g.visible = false;
    return g;
  };
  const heldBox = makeBox(pad, 0, -0.02 - L.BOX_HEIGHT / 2);
  const robX = L.stationXById("palletizer");
  const beltBoxes = Array.from({ length: BOX_BUFFER_CAPACITY }, (_, k) =>
    makeBox(queue, L.BOX_PICK_X - k * L.BOX_SPACING - robX, L.BOX_BELT_Y),
  );

  return {
    arm,
    queue,
    applyMats: (mats: StationMats, edge: THREE.LineBasicMaterial) => {
      for (const [m, slot] of slots) {
        m.material =
          slot === "body"
            ? mats.bodyById.palletizer
            : slot === "secondary"
              ? mats.secondary
              : mats.pole;
      }
      for (const e of edges) e.material = edge;
    },
    applyVisuals: (pose: PoseTarget, carry: boolean, beltCount: number) => {
      yaw.rotation.y = pose.yaw;
      up.rotation.z = pose.upZ;
      fore.rotation.z = pose.foreZ;
      wr.rotation.z = pose.wristZ;
      heldBox.visible = carry;
      for (let idx = 0; idx < beltBoxes.length; idx++) {
        const b = beltBoxes[idx];
        if (b) b.visible = idx < beltCount;
      }
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

type RobotAnim = {
  startP: number;
  targetP: number;
  curP: number;
  elapsed: number;
  wasActive: boolean;
  stackCount: number;
  st: StationState | undefined;
  syncedState: FactoryState | null;
};

function syncRobot(
  rig: ReturnType<typeof buildRobotRig>,
  state: FactoryState,
  anim: RobotAnim,
  placedBoxRef: RefObject<boolean>,
  snap = false,
) {
  const active = Boolean(anim.st?.hasBottle) && state.palletSwapTicksLeft === 0;
  const moving = snap
    ? active
    : active || (anim.targetP === 1 && anim.curP < 1);
  const p = anim.curP;
  const cap = BOX_BUFFER_CAPACITY;
  const buf = clamp(Math.floor(state.buffers[BOX_BUFFER_INDEX] ?? 0), 0, cap);
  const count = Math.min(cap, buf + (active && p < PICK_PROGRESS ? 1 : 0));
  const carry = active && p >= PICK_PROGRESS && p < PLACE_PROGRESS;
  placedBoxRef.current = active && p >= PLACE_PROGRESS;
  const pose = robotPose(moving ? p : 0, anim.stackCount, TMP_POSE);
  rig.applyVisuals(pose, carry, count);
}

/** Articulated four-axis robot palletizer with suction pad, held box, and outfeed belt boxes. */
export function RobotPalletizer({
  state,
  paused,
  reduced,
  mats,
  armRef,
  placedBoxRef,
}: {
  state: FactoryState;
  paused: boolean;
  reduced: boolean;
  mats: StationMats;
  armRef: (group: THREE.Group | null) => void;
  placedBoxRef: RefObject<boolean>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const rig = useMemo(() => buildRobotRig(), []);
  const edgeMat = useMemo(
    () => new THREE.LineBasicMaterial({ color: mats.edge }),
    [mats.edge],
  );
  const animRef = useRef<RobotAnim>({
    startP: 0,
    targetP: 0,
    curP: 0,
    elapsed: TICK_SECONDS,
    wasActive: false,
    stackCount: 0,
    st: undefined,
    syncedState: null,
  });
  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => () => edgeMat.dispose(), [edgeMat]);

  useEffect(() => {
    rig.applyMats(mats, edgeMat);
    const st = state.stations.find((s) => s.spec.id === "palletizer");
    const active = Boolean(st?.hasBottle) && state.palletSwapTicksLeft === 0;
    const simP = active && st ? clamp(st.progress, 0, 1) : 0;
    const anim = animRef.current;
    anim.st = st;
    if (paused || reduced || anim.syncedState === null) {
      anim.startP = anim.targetP = anim.curP = simP;
      anim.elapsed = TICK_SECONDS;
      anim.wasActive = active;
      anim.stackCount = state.palletBoxes;
      anim.syncedState = state;
      syncRobot(rig, state, anim, placedBoxRef, true);
      invalidate();
      return;
    }
    if (anim.syncedState === state) return;
    anim.syncedState = state;
    if (st?.stopReason !== null) {
      anim.startP = anim.targetP = anim.curP;
      anim.elapsed = TICK_SECONDS;
    } else if (active) {
      anim.startP = simP < anim.curP ? 0 : anim.curP;
      anim.targetP = simP;
      anim.elapsed = 0;
    } else if (anim.wasActive) {
      anim.startP = anim.curP;
      anim.targetP = 1;
      anim.elapsed = 0;
    } else {
      anim.startP = anim.targetP = anim.curP = 0;
      anim.elapsed = TICK_SECONDS;
    }
    if (st?.stopReason === null && (active || !anim.wasActive)) {
      anim.stackCount = state.palletBoxes;
    }
    anim.wasActive = active;
    syncRobot(rig, state, anim, placedBoxRef);
  }, [state, paused, reduced, mats, edgeMat, rig, invalidate, placedBoxRef]);

  useFrame((_, delta) => {
    if (paused || reduced) return;
    const anim = animRef.current;
    const st = anim.st;
    if (!st || st.stopReason !== null) return;
    anim.elapsed = Math.min(TICK_SECONDS, anim.elapsed + Math.min(delta, 0.1));
    anim.curP = lerp(anim.startP, anim.targetP, anim.elapsed / TICK_SECONDS);
    syncRobot(rig, state, anim, placedBoxRef);
  });

  return (
    <>
      <group ref={armRef}>
        <primitive object={rig.arm} dispose={null} />
      </group>
      <primitive object={rig.queue} dispose={null} />
    </>
  );
}
