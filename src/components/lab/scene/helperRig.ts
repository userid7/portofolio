import * as T from "three";
import type { HelperBlend } from "./helperBlend";
import type { HelperMats } from "./helperMats";
import {
  DESK_HOVER_Y,
  DESK_POS,
  HELPER_SCALE,
  type HelperPose,
} from "./helperPose";

export { applyHelperBlend, createHelperBlend } from "./helperBlend";
export type { HelperBlend } from "./helperBlend";
export { createHelperMats } from "./helperMats";
export type { HelperMats } from "./helperMats";
export {
  ACTIVE_POS,
  CHAIR_ORIGIN,
  CHAIR_SEAT_POS,
  DESK_HOVER_Y,
  DESK_POS,
  HELPER_SCALE,
  NEAR_SCALE,
  activeSpot,
  computeHelperPose,
  helperJobSpot,
} from "./helperPose";
export type { HelperBubbleKind, HelperPose } from "./helperPose";

type Slot = "flat" | "line" | "ink" | "edge" | "desk" | "body" | "shadow";

const PI = Math.PI;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const NOOP: T.Object3D["raycast"] = () => {};

/** Build the line-drawn AI helper, its desk and chair, and the station floor glow. */
export function buildHelperRig() {
  const geos: T.BufferGeometry[] = [];
  const slots: [T.Mesh | T.LineSegments, Slot][] = [];
  const track = <G extends T.BufferGeometry>(g: G) => (geos.push(g), g);
  const box = (w: number, h: number, d: number) =>
    track(new T.BoxGeometry(w, h, d));
  const cyl = (rt: number, rb: number, h: number, seg = 8) =>
    track(new T.CylinderGeometry(rt, rb, h, seg));
  const tube = (a: T.Vector3, b: T.Vector3, c: T.Vector3) =>
    track(
      new T.TubeGeometry(
        new T.QuadraticBezierCurve3(a, b, c),
        12,
        0.012,
        6,
        false,
      ),
    );
  const add = (g: T.BufferGeometry, slot: Slot, p: T.Object3D) => {
    const m = new T.Mesh(g);
    p.add(m);
    slots.push([m, slot]);
    return m;
  };
  const edged = (g: T.BufferGeometry, slot: Slot, p: T.Object3D) => {
    const m = add(g, slot, p);
    const l = new T.LineSegments(track(new T.EdgesGeometry(g, 20)));
    m.add(l);
    slots.push([l, "edge"]);
    return m;
  };

  const scene = new T.Group();
  const root = new T.Group();
  const body = new T.Group();
  root.scale.setScalar(HELPER_SCALE);
  root.position.set(DESK_POS.x, DESK_HOVER_Y, DESK_POS.z);
  root.add(body);
  scene.add(root);

  const r = 0.22;
  const ballG = track(new T.SphereGeometry(1, 32, 24));
  const ball = add(ballG, "flat", body);
  ball.scale.setScalar(r);
  add(ballG, "line", ball).scale.setScalar(1 + 0.018 / r);

  const fz = (dx: number, dy: number) =>
    Math.sqrt(r * r - dx * dx - dy * dy) + 0.004;
  const eyeBaseY = r * 0.15;
  const eyes = ([-1, 1] as const).map((s) => {
    const e = add(ballG, "ink", body);
    e.position.set(s * r * 0.3, r * 0.18, fz(r * 0.3, r * 0.18));
    e.scale.set(r * 0.1, eyeBaseY, r * 0.06);
    return e;
  });
  const smile = add(
    track(new T.TorusGeometry(r * 0.17, r * 0.03, 6, 20, PI)),
    "ink",
    body,
  );
  smile.position.set(0, -r * 0.08, fz(0, r * 0.08));
  smile.rotation.z = PI;

  add(cyl(0.012, 0.012, 0.13, 6), "ink", body).position.y = 0.27;
  edged(cyl(0.028, 0.028, 0.03, 8), "flat", body).position.y = 0.34;
  const rotor = new T.Group();
  rotor.position.y = 0.36;
  body.add(rotor);
  const bladeG = box(0.3, 0.012, 0.07);
  for (const s of [-1, 1] as const) {
    const blade = edged(bladeG, "flat", rotor);
    blade.position.x = s * 0.16;
    blade.rotation.x = s * 0.25;
  }

  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const makeArm = (s: -1 | 1) => {
    const pivot = new T.Group();
    pivot.position.set(s * 0.21, -0.04, 0);
    const hand = new T.Group();
    hand.rotation.z = s * 0.5;
    pivot.add(hand);
    add(
      tube(V(0, 0, 0), V(s * 0.16 * 0.28, -0.08, 0), V(0, -0.16, 0)),
      "ink",
      hand,
    );
    body.add(pivot);
    return { pivot, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const sleepArms = new T.Group();
  sleepArms.visible = false;
  body.add(sleepArms);
  const elbowG = track(new T.SphereGeometry(0.012, 8, 6));
  const elbow = V(0.37, 0.25, -0.05);
  const upG = tube(V(0.19, -0.04, 0.02), V(0.36, 0.02, 0.02), elbow);
  const foreG = tube(elbow, V(0.26, 0.31, -0.12), V(0.07, 0.18, -0.2));
  for (const s of [-1, 1] as const) {
    const side = new T.Group();
    side.scale.x = s;
    add(upG, "ink", side);
    add(foreG, "ink", side);
    add(elbowG, "ink", side).position.copy(elbow);
    sleepArms.add(side);
  }

  const say = new T.Sprite();
  say.position.y = 0.9;
  say.scale.set(0.6, 0.6, 1);
  say.renderOrder = 9;
  say.visible = false;
  root.add(say);

  const shadow = add(
    track(new T.CircleGeometry(0.2 * HELPER_SCALE, 24)),
    "shadow",
    scene,
  );
  shadow.rotation.x = -PI / 2;
  shadow.position.set(DESK_POS.x, 0.005, DESK_POS.z);
  shadow.renderOrder = 1;

  const desk = new T.Group();
  desk.position.set(DESK_POS.x, 0, DESK_POS.z);
  desk.scale.setScalar(HELPER_SCALE);
  scene.add(desk);
  edged(box(1.1, 0.5, 0.75), "desk", desk).position.set(0, 0.25, 0);
  const mon = edged(box(0.42, 0.28, 0.05), "body", desk);
  mon.position.set(0.36, 0.66, -0.05);
  mon.rotation.y = -0.7;

  const chair = new T.Group();
  chair.position.set(0, 0, -0.8);
  desk.add(chair);
  edged(box(0.5, 0.06, 0.46), "body", chair).position.y = 0.42;
  edged(cyl(0.03, 0.03, 0.38, 8), "body", chair).position.y = 0.21;
  edged(box(0.5, 0.03, 0.06), "body", chair).position.y = 0.02;
  edged(box(0.06, 0.03, 0.5), "body", chair).position.y = 0.02;
  const back = edged(box(0.5, 0.5, 0.05), "body", chair);
  back.position.set(0, 0.72, -0.26);
  back.rotation.x = -0.35;

  const jobGlow = new T.Group();
  jobGlow.visible = false;
  scene.add(jobGlow);
  const glowDisc = new T.Mesh(track(new T.CircleGeometry(1.5, 36)));
  glowDisc.rotation.x = -PI / 2;
  glowDisc.position.y = 0.008;
  glowDisc.renderOrder = 2;
  const glowRing = new T.Mesh(track(new T.RingGeometry(1.18, 1.24, 36)));
  glowRing.rotation.x = -PI / 2;
  glowRing.position.y = 0.009;
  glowRing.renderOrder = 2;
  jobGlow.add(glowDisc, glowRing);

  scene.traverse((o) => {
    o.raycast = NOOP;
  });

  return {
    scene,
    root,
    applyMats: (m: HelperMats) => {
      slots.forEach(([o, k]) => (o.material = m[k]));
      say.material = m.say;
      glowDisc.material = m.glow;
      glowRing.material = m.glowRing;
    },
    applyPose: (
      b: HelperBlend,
      pose: HelperPose,
      rotorAngle: number,
      m: HelperMats,
      snap: boolean,
    ) => {
      root.position.set(b.x, b.y, b.z);
      root.scale.setScalar(b.scale);
      root.rotation.y = b.facing;
      body.rotation.set(b.bodyX, 0, b.bodyZ);
      rotor.rotation.y = rotorAngle;

      const settled = snap || Math.hypot(pose.x - b.x, pose.z - b.z) < 0.45;
      const asleepArms = pose.sleepArms && settled;
      armL.pivot.visible = armR.pivot.visible = !asleepArms;
      sleepArms.visible = asleepArms;
      armL.pivot.rotation.set(b.armLx, 0, b.armLz);
      armR.pivot.rotation.set(b.armRx, 0, b.armRz);
      armR.hand.scale.y = b.armRScaleY;

      for (const e of eyes) e.scale.y = eyeBaseY * pose.eyeScaleY;

      shadow.visible = b.scale < HELPER_SCALE * 1.2;
      shadow.position.set(b.x, 0.005, b.z);
      shadow.scale.setScalar(
        Math.max(0.45, 1 - 0.25 * clamp(b.y - 0.68, 0, 1.5)),
      );

      if (
        pose.bubble &&
        (snap || Math.hypot(pose.x - b.x, pose.z - b.z) < 0.8)
      ) {
        if (m.say.map !== m.tex[pose.bubble]) {
          m.say.map = m.tex[pose.bubble];
          m.say.needsUpdate = true;
        }
        m.say.opacity = pose.bubbleOpacity;
        say.position.y = pose.bubbleY;
        say.visible = true;
      } else {
        say.visible = false;
      }

      const glowAlpha = b.glowOpacity * (pose.glowVisible ? pose.glowPulse : 1);
      jobGlow.visible = b.glowOpacity > 0.01;
      jobGlow.position.x = b.glowX;
      m.glow.opacity = glowAlpha;
      m.glowRing.opacity = glowAlpha * 0.65;
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

export type HelperRig = ReturnType<typeof buildHelperRig>;
