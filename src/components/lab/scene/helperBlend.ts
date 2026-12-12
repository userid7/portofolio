import {
  DESK_HOVER_Y,
  DESK_POS,
  HELPER_SCALE,
  type HelperPose,
} from "./helperPose";
import { shortestAngleDelta } from "./workerBlend";

const { PI, atan2, exp, abs } = Math;
const TWO_PI = PI * 2;
const POS_RATE = 5.5;
const FACING_RATE = 10;
const POSE_RATE = 12;
const GLOW_RATE = 8;

export interface HelperBlend {
  x: number;
  y: number;
  z: number;
  scale: number;
  facing: number;
  bodyX: number;
  bodyZ: number;
  armLx: number;
  armLz: number;
  armRx: number;
  armRz: number;
  armRScaleY: number;
  glowX: number;
  glowOpacity: number;
  ready: boolean;
}

/** Create mutable state for exponentially damping helper position and joints. */
export function createHelperBlend(): HelperBlend {
  return {
    x: DESK_POS.x,
    y: DESK_HOVER_Y,
    z: DESK_POS.z,
    scale: HELPER_SCALE,
    facing: atan2(1.2 - DESK_POS.x, -DESK_POS.z),
    bodyX: 0,
    bodyZ: 0,
    armLx: 0,
    armLz: 0,
    armRx: 0,
    armRz: 0,
    armRScaleY: 1,
    glowX: 0,
    glowOpacity: 0,
    ready: false,
  };
}

/** Damp position, scale, facing, joint angles, and glow toward `target`, or snap immediately. */
export function applyHelperBlend(
  b: HelperBlend,
  target: HelperPose,
  dt: number,
  snap: boolean,
): void {
  const goalGlow = target.glowVisible ? 1 : 0;
  if (snap || !b.ready) {
    b.x = target.x;
    b.y = target.y;
    b.z = target.z;
    b.scale = target.scale;
    b.facing = target.facing;
    b.bodyX = target.bodyX;
    b.bodyZ = target.bodyZ;
    b.armLx = target.armLx;
    b.armLz = target.armLz;
    b.armRx = target.armRx;
    b.armRz = target.armRz;
    b.armRScaleY = target.armRScaleY;
    b.glowX = target.glowVisible ? target.glowX : b.glowX;
    b.glowOpacity = goalGlow;
    b.ready = true;
    return;
  }

  const kp = 1 - exp(-POS_RATE * dt);
  const kf = 1 - exp(-FACING_RATE * dt);
  const kj = 1 - exp(-POSE_RATE * dt);
  const kg = 1 - exp(-GLOW_RATE * dt);

  b.x += (target.x - b.x) * kp;
  b.y += (target.y - b.y) * kp;
  b.z += (target.z - b.z) * kp;
  b.scale += (target.scale - b.scale) * kp;
  b.facing += shortestAngleDelta(b.facing, target.facing) * kf;
  if (b.facing > PI) b.facing -= TWO_PI;
  else if (b.facing < -PI) b.facing += TWO_PI;

  b.bodyX += (target.bodyX - b.bodyX) * kj;
  b.bodyZ += (target.bodyZ - b.bodyZ) * kj;
  b.armLx += (target.armLx - b.armLx) * kj;
  b.armLz += (target.armLz - b.armLz) * kj;
  b.armRx += (target.armRx - b.armRx) * kj;
  b.armRz += (target.armRz - b.armRz) * kj;
  b.armRScaleY += (target.armRScaleY - b.armRScaleY) * kj;
  if (target.glowVisible) {
    b.glowX =
      b.glowOpacity < 0.05
        ? target.glowX
        : b.glowX + (target.glowX - b.glowX) * kp;
  }
  b.glowOpacity += (goalGlow - b.glowOpacity) * kg;
  if (abs(b.glowOpacity - goalGlow) < 0.005) b.glowOpacity = goalGlow;
}
