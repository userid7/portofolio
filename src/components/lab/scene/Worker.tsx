"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  STATIONS,
  TICK_SECONDS,
  type FactoryState,
  type StationId,
} from "../../../lib/factory/factory";
import {
  REPAIR_DURATION,
  repairPhase,
  stepToward,
  workerGoal,
  type RepairPhase,
  type WorkerGoal,
} from "../../../lib/lab/crew";
import { stationX, stationXById } from "./layout";
import { applyPoseBlend, createPoseBlend } from "./workerBlend";
import {
  WALKWAY_Z,
  WORKER_SCALE,
  buildWorkerRig,
  createWorkerMats,
  raiseArms,
  swingPose,
  walkPose,
  type WorkerMats,
  type WorkerRig,
  type WorkerTheme,
} from "./workerRig";

const { PI, sin, abs, max, min, atan2, hypot } = Math;
const MIN_X = stationX(0) - 0.6;
const MAX_X = stationX(STATIONS.length - 1) + 0.6;
const CAM_X = 7.924;
const CAM_Z = 18.003;
const PANIC_W = PI / 2;
const INSP_X = stationXById("inspection");
const BIN_L = INSP_X - 0.45;
const BIN_R = INSP_X + 0.65;
const TGT = { x: 0, z: WALKWAY_Z };
const clamp = (v: number, lo: number, hi: number) => min(hi, max(lo, v));
const smooth = (s: number) => s * s * (3 - 2 * s);
const faceCam = (x: number) => atan2(CAM_X - x, CAM_Z - WALKWAY_Z);

/** Nearest z the worker may stand at, keeping clear of the inspection reject bin. */
function minSafeZ(x: number): number {
  if (x >= BIN_L && x <= BIN_R) return 1.25;
  const d = x < BIN_L ? BIN_L - x : x - BIN_R;
  return d < 0.5 ? 1.25 - 0.45 * (d / 0.5) : 0.8;
}

const initAnim = () => ({
  x: 0,
  z: WALKWAY_Z,
  facing: faceCam(0),
  dir: 1,
  clock: 0,
  panicT: 0,
  faultIdx: -1,
  jump: 0,
  repT: 0,
  lastEl: 0,
  lastRep: -1,
  wasRep: false,
  cheer: 0,
  blend: createPoseBlend(faceCam(0)),
});
type Anim = ReturnType<typeof initAnim>;

/** Step toward a target, turning to face the direction of travel while moving. */
function moveTo(a: Anim, tx: number, tz: number, speed: number, dt: number) {
  const moved = hypot(tx - a.x, tz - a.z) > 1e-4;
  TGT.x = tx;
  TGT.z = tz;
  const step = stepToward(a, TGT, speed, dt);
  a.x = step.x;
  a.z = step.z;
  if (moved) a.facing = step.facing;
  return step;
}

/** `live` is 0 when paused (still pose) and 1 otherwise; it scales every wobble. */
function poseRepair(
  rig: WorkerRig,
  ph: Extract<RepairPhase, { spot: unknown }>,
  t: number,
  sx: number,
  sz: number,
  live: number,
) {
  if (ph.phase === "hammer") {
    if (live) swingPose(rig, t, 9, 0.7, 0.75, sx + ph.spot.dx * 0.6, sz);
    else rig.armR.pivot.rotation.x = -1.55;
  } else if (ph.phase === "tap") {
    rig.armR.pivot.rotation.x = -1.25 - live * 0.22 * sin(t * 16);
    rig.body.rotation.set(0.12, 0, -0.18);
  } else if (ph.phase === "sweat") {
    rig.armR.pivot.rotation.x = -0.3;
    rig.armL.pivot.rotation.set(
      -0.5,
      0,
      -2.2 + live * 0.35 * sin(ph.localTime * 9),
    );
    rig.body.rotation.z = 0.12;
    const d = live ? (ph.localTime * 1.4) % 1 : 0.3;
    rig.drop.visible = true;
    rig.drop.position.set(0.3, 0.85 - 0.45 * d, 0.12);
    rig.drop.material.opacity = 1 - d;
  } else {
    rig.root.scale.y = WORKER_SCALE * (0.86 + live * 0.04 * abs(sin(t * 11)));
    if (live) swingPose(rig, t, 11, 0.6, 0.4, sx, sz);
    else rig.armR.pivot.rotation.x = -1.55;
  }
}

function stepWorker(
  rig: WorkerRig,
  a: Anim,
  goal: WorkerGoal,
  repairId: StationId | undefined,
  paused: boolean,
  mats: WorkerMats,
  dt: number,
) {
  const live = paused ? 0 : 1;
  rig.resetPose();
  if (!paused) {
    a.clock += dt;
    if (a.wasRep && goal.kind !== "repair") a.cheer = 1.2;
    if (goal.kind === "repair") a.cheer = 0;
    a.wasRep = goal.kind === "repair";
    if (goal.kind !== "fault") {
      a.faultIdx = -1;
      a.jump = 0;
    }
  }
  if (!paused && a.cheer > 0) {
    a.cheer = max(0, a.cheer - dt);
    a.facing = atan2(0.3, 1);
    raiseArms(rig, -2.6, 2.6);
    rig.root.position.y = 0.12 * WORKER_SCALE * abs(sin((1.2 - a.cheer) * 8));
  } else if (goal.kind === "patrol") {
    if (paused) {
      a.x = clamp(a.x, MIN_X, MAX_X);
      a.z = WALKWAY_Z;
      a.facing = faceCam(a.x);
    } else {
      const gx = a.dir > 0 ? MAX_X : MIN_X;
      const tx = a.z < WALKWAY_Z - 0.05 ? a.x : gx;
      const step = moveTo(a, tx, WALKWAY_Z, 1.1, dt);
      if (step.arrived && tx === gx) a.dir *= -1;
      walkPose(rig, a.clock * 7);
    }
  } else if (goal.kind === "warning") {
    const tx = stationX(goal.index);
    const step = paused ? null : moveTo(a, tx, WALKWAY_Z, 1.1, dt);
    if (step && !step.arrived) {
      walkPose(rig, a.clock * 7);
    } else {
      a.x = tx;
      a.z = WALKWAY_Z;
      a.facing = PI;
      rig.armR.pivot.rotation.set(live * 0.25 * sin(a.clock * 16), 0, PI - 0.2);
      rig.body.rotation.z = -0.2 + live * 0.05 * sin(a.clock * 3);
      rig.setBubble(mats, "?");
    }
  } else if (goal.kind === "fault") {
    const tx = stationX(goal.index);
    const tz = max(1, minSafeZ(tx));
    rig.setBubble(mats, "!");
    if (paused) {
      a.x = tx;
      a.z = tz;
      a.facing = PI;
      a.faultIdx = goal.index;
      a.jump = 0;
    } else {
      if (a.faultIdx !== goal.index) {
        a.faultIdx = goal.index;
        a.jump = 1;
      }
      if (a.jump > 0) {
        a.jump = max(0, a.jump - dt);
        a.facing = atan2(tx - a.x, -a.z);
        rig.root.position.y = 0.38 * WORKER_SCALE * sin(PI * (1 - a.jump));
        raiseArms(rig, -2.4, 2.4);
      } else if (moveTo(a, tx, tz, 2.4, dt).arrived) {
        a.facing = PI;
      } else {
        walkPose(rig, a.clock * 13, 0.8, 0.8);
      }
    }
  } else if (goal.kind === "panic") {
    if (paused) {
      a.x = 0;
      a.z = WALKWAY_Z;
      a.facing = faceCam(0);
    } else {
      a.panicT += dt;
      const tx = 4 * sin(PANIC_W * a.panicT);
      const sway = 0.45 * sin(2 * PANIC_W * a.panicT);
      moveTo(a, tx, max(WALKWAY_Z + sway, minSafeZ(tx)), 4, dt);
      walkPose(rig, a.clock * 16, 0.85, 0);
    }
    raiseArms(
      rig,
      -(PI - 0.55) + live * 0.35 * sin(a.clock * 17),
      PI - 0.55 + live * 0.35 * sin(a.clock * 17 + 1.3),
    );
    if (!paused) rig.body.rotation.z = 0.15 * sin(a.clock * 9);
    rig.setBubble(mats, "!!");
  } else {
    const { index, elapsed } = goal;
    const reset = paused || a.lastRep !== index || elapsed < a.lastEl;
    a.repT = reset
      ? elapsed
      : min(REPAIR_DURATION, elapsed + TICK_SECONDS, max(elapsed, a.repT + dt));
    a.lastEl = elapsed;
    a.lastRep = index;
    rig.hammer.visible = true;
    const sx = stationX(index);
    const ph = repairPhase(a.repT);
    const move = ph.phase === "move";
    const from = move ? ph.from : ph.spot;
    const to = move ? ph.to : ph.spot;
    const s = move ? smooth(ph.progress) : 0;
    const tx = sx + (from.dx + (to.dx - from.dx) * s);
    const tz = max(from.z + (to.z - from.z) * s, minSafeZ(tx));
    if (paused) {
      a.x = tx;
      a.z = tz;
    }
    const step = paused ? null : moveTo(a, tx, tz, 2.4, dt);
    if (step && (!step.arrived || move)) {
      walkPose(rig, a.clock * 14, 0.9, 0.6);
    } else if (move) {
      a.facing = atan2(to.dx - from.dx, to.z - from.z);
    } else {
      a.facing = atan2(ph.spot.faceX, ph.spot.faceZ);
      poseRepair(
        rig,
        ph,
        a.clock,
        sx,
        repairId === "inspection" ? 0.99 : 0.42,
        live,
      );
    }
  }
  a.z = max(a.z, minSafeZ(a.x));
  rig.root.position.x = a.x;
  rig.root.position.z = a.z;
  applyPoseBlend(rig, a.blend, a.facing, dt, paused);
  rig.shadow.position.set(a.x, 0.004, a.z);
}

const HIT_RADIUS = 0.35;
const HIT_CENTER_Y = 0.32 * WORKER_SCALE;

/** Line-drawn factory worker reacting to station alarms and performing repairs. */
export function Worker({
  state,
  paused,
  theme,
  onHover,
}: {
  state: FactoryState;
  paused: boolean;
  theme: WorkerTheme;
  onHover?: (over: boolean, x: number, y: number) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const goal = useMemo(() => workerGoal(state), [state]);
  const repairId =
    goal.kind === "repair" ? state.stations[goal.index]?.spec.id : undefined;
  const rig = useMemo(() => buildWorkerRig(), []);
  const mats = useMemo(() => createWorkerMats(theme), [theme]);
  const hitGeo = useMemo(
    () => new THREE.SphereGeometry(HIT_RADIUS, 16, 12),
    [],
  );
  const hitMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    [],
  );
  const hitRef = useRef<THREE.Mesh>(null);
  const [anim] = useState(initAnim);
  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => () => mats.dispose(), [mats]);
  useEffect(() => () => hitGeo.dispose(), [hitGeo]);
  useEffect(() => () => hitMat.dispose(), [hitMat]);
  useEffect(() => {
    rig.applyMats(mats);
    if (paused) {
      stepWorker(rig, anim, goal, repairId, true, mats, 0);
      hitRef.current?.position.set(
        anim.x,
        rig.root.position.y + HIT_CENTER_Y,
        anim.z,
      );
    }
    invalidate();
  }, [rig, anim, goal, repairId, paused, mats, invalidate]);

  useFrame((_, delta) => {
    if (paused) return;
    stepWorker(rig, anim, goal, repairId, false, mats, min(delta, 0.1));
    hitRef.current?.position.set(
      anim.x,
      rig.root.position.y + HIT_CENTER_Y,
      anim.z,
    );
  });

  return (
    <>
      <primitive object={rig.scene} dispose={null} />
      <mesh
        ref={hitRef}
        geometry={hitGeo}
        material={hitMat}
        position={[0, HIT_CENTER_Y, WALKWAY_Z]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (e.nativeEvent.pointerType !== "touch") {
            onHover?.(true, e.nativeEvent.clientX, e.nativeEvent.clientY);
          }
        }}
        onPointerOut={() => onHover?.(false, 0, 0)}
      />
    </>
  );
}
