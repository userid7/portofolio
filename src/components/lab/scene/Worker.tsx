"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { TICK_SECONDS, type FactoryState } from "../../../lib/factory/factory";
import {
  REPAIR_DURATION,
  repairPhase,
  stepToward,
  workerGoal,
  type RepairPhase,
  type WorkerGoal,
} from "../../../lib/lab/crew";
import { stationX } from "./layout";
import {
  WALKWAY_Z,
  WORKER_SCALE,
  buildWorkerRig,
  createWorkerMats,
  swingPose,
  walkPose,
  type WorkerMats,
  type WorkerRig,
  type WorkerTheme,
} from "./workerRig";

const { PI, sin, abs, max, min, atan2, hypot } = Math;
const MIN_X = stationX(0) - 0.6;
const MAX_X = stationX(4) + 0.6;
const CAM_X = 7.624;
const CAM_Z = 18.003;
const PANIC_W = PI / 2;
const BIN_L = stationX(3) - 0.45;
const BIN_R = stationX(3) + 0.65;
const POS = { x: 0, z: WALKWAY_Z };
const TGT = { x: 0, z: WALKWAY_Z };
const clamp = (v: number, lo: number, hi: number) => min(hi, max(lo, v));
const smooth = (s: number) => s * s * (3 - 2 * s);

function minSafeZ(x: number): number {
  if (x >= BIN_L && x <= BIN_R) return 1.25;
  const d = x < BIN_L ? BIN_L - x : x - BIN_R;
  return d < 0.5 ? 1.25 - 0.45 * (d / 0.5) : 0.8;
}

const initAnim = () => ({
  x: 0,
  z: WALKWAY_Z,
  facing: atan2(CAM_X, CAM_Z - WALKWAY_Z),
  dir: 1 as 1 | -1,
  clock: 0,
  panicT: 0,
  faultIdx: -1,
  jump: 0,
  repT: 0,
  lastEl: 0,
  lastRep: -1,
  wasRep: false,
  cheer: 0,
});
type Anim = ReturnType<typeof initAnim>;

function moveTo(a: Anim, tx: number, tz: number, speed: number, dt: number) {
  POS.x = a.x;
  POS.z = a.z;
  TGT.x = tx;
  TGT.z = tz;
  const step = stepToward(POS, TGT, speed, dt);
  a.x = step.x;
  a.z = step.z;
  return step;
}

function poseRepair(
  rig: WorkerRig,
  ph: Extract<RepairPhase, { spot: unknown }>,
  t: number,
  sx: number,
  sz: number,
  paused: boolean,
) {
  if (ph.phase === "hammer") {
    if (paused) rig.armR.pivot.rotation.x = -1.55;
    else swingPose(rig, t, 9, 0.7, 0.75, sx, ph.spot.dx * 0.6, sz);
  } else if (ph.phase === "tap") {
    rig.armR.pivot.rotation.x = -1.25 - (paused ? 0 : 0.22 * sin(t * 16));
    rig.body.rotation.set(0.12, 0, -0.18);
  } else if (ph.phase === "sweat") {
    rig.armR.pivot.rotation.x = -0.3;
    const wave = paused ? 0 : 0.35 * sin(ph.localTime * 9);
    rig.armL.pivot.rotation.set(-0.5, 0, -2.2 + wave);
    rig.body.rotation.z = 0.12;
    const d = paused ? 0.3 : (ph.localTime * 1.4) % 1;
    rig.drop.visible = true;
    rig.drop.position.set(0.3, 0.85 - 0.45 * d, 0.12);
    rig.drop.material.opacity = 1 - d;
  } else {
    const bob = paused ? 0 : 0.04 * abs(sin(t * 11));
    rig.root.scale.y = WORKER_SCALE * (0.86 + bob);
    if (paused) rig.armR.pivot.rotation.x = -1.55;
    else swingPose(rig, t, 11, 0.6, 0.4, sx, 0, sz);
  }
}

function stepWorker(
  rig: WorkerRig,
  a: Anim,
  goal: WorkerGoal,
  paused: boolean,
  mats: WorkerMats,
  dt: number,
) {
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
    rig.armL.hand.scale.y = rig.armR.hand.scale.y = 1.35;
    rig.armL.pivot.rotation.z = -2.6;
    rig.armR.pivot.rotation.z = 2.6;
    rig.root.position.y = 0.12 * WORKER_SCALE * abs(sin((1.2 - a.cheer) * 8));
  } else if (goal.kind === "patrol") {
    if (paused) {
      a.x = clamp(a.x, MIN_X, MAX_X);
      a.z = WALKWAY_Z;
      a.facing = atan2(CAM_X - a.x, CAM_Z - WALKWAY_Z);
    } else {
      const gx = a.dir > 0 ? MAX_X : MIN_X;
      const tx = a.z < WALKWAY_Z - 0.05 ? a.x : gx;
      const moved = hypot(tx - a.x, WALKWAY_Z - a.z) > 1e-4;
      const step = moveTo(a, tx, WALKWAY_Z, 1.1, dt);
      if (moved) a.facing = step.facing;
      if (step.arrived && tx === gx) a.dir = a.dir > 0 ? -1 : 1;
      walkPose(rig, a.clock * 7);
    }
  } else if (goal.kind === "warning") {
    const tx = stationX(goal.index);
    const step = paused ? null : moveTo(a, tx, WALKWAY_Z, 1.1, dt);
    if (step && !step.arrived) {
      a.facing = step.facing;
      walkPose(rig, a.clock * 7);
    } else {
      a.x = tx;
      a.z = WALKWAY_Z;
      a.facing = PI;
      rig.armR.pivot.rotation.set(
        paused ? 0 : 0.25 * sin(a.clock * 16),
        0,
        PI - 0.2,
      );
      rig.body.rotation.z = -0.2 + (paused ? 0 : 0.05 * sin(a.clock * 3));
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
        rig.armL.hand.scale.y = rig.armR.hand.scale.y = 1.35;
        rig.armL.pivot.rotation.z = -2.4;
        rig.armR.pivot.rotation.z = 2.4;
      } else {
        const step = moveTo(a, tx, tz, 2.4, dt);
        if (!step.arrived) {
          a.facing = step.facing;
          walkPose(rig, a.clock * 13, 0.8, 0.8);
        } else a.facing = PI;
      }
    }
  } else if (goal.kind === "panic") {
    if (paused) {
      a.x = 0;
      a.z = WALKWAY_Z;
      a.facing = atan2(CAM_X, CAM_Z - WALKWAY_Z);
    } else {
      a.panicT += dt;
      const tx = 4 * sin(PANIC_W * a.panicT);
      const tz = max(
        WALKWAY_Z + 0.45 * sin(2 * PANIC_W * a.panicT),
        minSafeZ(tx),
      );
      const moved = hypot(tx - a.x, tz - a.z) > 1e-4;
      const step = moveTo(a, tx, tz, 4, dt);
      if (moved) a.facing = step.facing;
      walkPose(rig, a.clock * 16, 0.85, 0);
    }
    rig.armL.hand.scale.y = rig.armR.hand.scale.y = 1.35;
    const wL = paused ? 0 : 0.35 * sin(a.clock * 17);
    const wR = paused ? 0 : 0.35 * sin(a.clock * 17 + 1.3);
    rig.armL.pivot.rotation.z = -(PI - 0.55) + wL;
    rig.armR.pivot.rotation.z = PI - 0.55 + wR;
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
    const s = ph.phase === "move" ? smooth(ph.progress) : 0;
    const tx =
      sx +
      (ph.phase === "move"
        ? ph.from.dx + (ph.to.dx - ph.from.dx) * s
        : ph.spot.dx);
    const tz = max(
      ph.phase === "move" ? ph.from.z + (ph.to.z - ph.from.z) * s : ph.spot.z,
      minSafeZ(tx),
    );
    const moved = hypot(tx - a.x, tz - a.z) > 1e-4;
    const step = paused ? null : moveTo(a, tx, tz, 2.4, dt);
    if (paused) {
      a.x = tx;
      a.z = tz;
    }
    if (step && (!step.arrived || ph.phase === "move")) {
      if (moved) a.facing = step.facing;
      walkPose(rig, a.clock * 14, 0.9, 0.6);
    } else if (ph.phase === "move") {
      a.facing = atan2(ph.to.dx - ph.from.dx, ph.to.z - ph.from.z);
    } else {
      a.facing = atan2(ph.spot.faceX, ph.spot.faceZ);
      poseRepair(rig, ph, a.clock, sx, index === 3 ? 0.99 : 0.42, paused);
    }
  }
  a.z = max(a.z, minSafeZ(a.x));
  rig.root.position.x = a.x;
  rig.root.position.z = a.z;
  rig.root.rotation.y = a.facing;
  rig.shadow.position.set(a.x, 0.004, a.z);
}

/** Line-drawn factory worker reacting to station alarms and performing repairs. */
export function Worker({
  state,
  paused,
  theme,
}: {
  state: FactoryState;
  paused: boolean;
  theme: WorkerTheme;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const goal = useMemo(() => workerGoal(state), [state]);
  const rig = useMemo(() => buildWorkerRig(), []);
  const mats = useMemo(() => createWorkerMats(theme), [theme]);
  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => () => mats.dispose(), [mats]);
  useEffect(() => {
    rig.applyMats(mats);
  }, [rig, mats]);
  const animRef = useRef<Anim>(null);
  const simRef = useRef({ goal, paused, mats });

  useEffect(() => {
    simRef.current = { goal, paused, mats };
    animRef.current ??= initAnim();
    if (paused) stepWorker(rig, animRef.current, goal, true, mats, 0);
    invalidate();
  }, [rig, goal, paused, mats, invalidate]);

  useFrame((_, delta) => {
    const s = simRef.current;
    animRef.current ??= initAnim();
    if (!s.paused)
      stepWorker(rig, animRef.current, s.goal, false, s.mats, min(delta, 0.1));
  });

  return <primitive object={rig.scene} dispose={null} />;
}
