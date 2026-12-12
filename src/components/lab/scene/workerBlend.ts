import type { WorkerRig } from "./workerRig";

const PI = Math.PI;
const TWO_PI = PI * 2;
const POSE_RATE = 12;
const FACING_RATE = 10;

export interface PoseBlend {
  armLx: number;
  armLz: number;
  armRx: number;
  armRz: number;
  handLy: number;
  handRy: number;
  bodyX: number;
  bodyZ: number;
  rootY: number;
  rootSy: number;
  facing: number;
  ready: boolean;
}

/** Mutable pose cache used to damp worker joints without per-frame allocations. */
export function createPoseBlend(facing: number): PoseBlend {
  return {
    armLx: 0,
    armLz: 0,
    armRx: 0,
    armRz: 0,
    handLy: 1,
    handRy: 1,
    bodyX: 0,
    bodyZ: 0,
    rootY: 0,
    rootSy: 1,
    facing,
    ready: false,
  };
}

/** Signed shortest angular difference from `from` to `to` in [-pi, pi]. */
export function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % TWO_PI;
  if (d > PI) d -= TWO_PI;
  else if (d < -PI) d += TWO_PI;
  return d;
}

/** Damp computed joint targets from the previous frame, or snap when paused. */
export function applyPoseBlend(
  rig: WorkerRig,
  b: PoseBlend,
  targetFacing: number,
  dt: number,
  snap: boolean,
): void {
  const { armL, armR, body, root } = rig;
  if (snap || !b.ready) {
    b.armLx = armL.pivot.rotation.x;
    b.armLz = armL.pivot.rotation.z;
    b.armRx = armR.pivot.rotation.x;
    b.armRz = armR.pivot.rotation.z;
    b.handLy = armL.hand.scale.y;
    b.handRy = armR.hand.scale.y;
    b.bodyX = body.rotation.x;
    b.bodyZ = body.rotation.z;
    b.rootY = root.position.y;
    b.rootSy = root.scale.y;
    b.facing = targetFacing;
    b.ready = true;
    root.rotation.y = b.facing;
    return;
  }
  const k = 1 - Math.exp(-POSE_RATE * dt);
  const kf = 1 - Math.exp(-FACING_RATE * dt);
  b.armLx += (armL.pivot.rotation.x - b.armLx) * k;
  b.armLz += (armL.pivot.rotation.z - b.armLz) * k;
  b.armRx += (armR.pivot.rotation.x - b.armRx) * k;
  b.armRz += (armR.pivot.rotation.z - b.armRz) * k;
  b.handLy += (armL.hand.scale.y - b.handLy) * k;
  b.handRy += (armR.hand.scale.y - b.handRy) * k;
  b.bodyX += (body.rotation.x - b.bodyX) * k;
  b.bodyZ += (body.rotation.z - b.bodyZ) * k;
  b.rootY += (root.position.y - b.rootY) * k;
  b.rootSy += (root.scale.y - b.rootSy) * k;
  b.facing += shortestAngleDelta(b.facing, targetFacing) * kf;
  if (b.facing > PI) b.facing -= TWO_PI;
  else if (b.facing < -PI) b.facing += TWO_PI;

  armL.pivot.rotation.x = b.armLx;
  armL.pivot.rotation.z = b.armLz;
  armR.pivot.rotation.x = b.armRx;
  armR.pivot.rotation.z = b.armRz;
  armL.hand.scale.y = b.handLy;
  armR.hand.scale.y = b.handRy;
  body.rotation.x = b.bodyX;
  body.rotation.z = b.bodyZ;
  root.position.y = b.rootY;
  root.scale.y = b.rootSy;
  root.rotation.y = b.facing;
}
