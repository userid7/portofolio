"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FactoryState } from "../../../lib/factory/factory";
import {
  ANSWER_LINGER_MS,
  INITIAL_HELPER_INFO,
  JOB_DURATION_MS,
  helperMoodAt,
  type HelperMood,
  type HelperState,
} from "../../../lib/lab/helper";
import {
  DESK_HOVER_Y,
  DESK_POS,
  HELPER_SCALE,
  applyHelperBlend,
  buildHelperRig,
  computeHelperPose,
  createHelperBlend,
  createHelperMats,
  type HelperBlend,
  type HelperMats,
  type HelperRig,
} from "./helperRig";
import { CAM_TARGET } from "./layout";
import type { WorkerTheme } from "./workerRig";

const HIT_RADIUS = 0.34;
const DEFAULT_HELPER: HelperState = {
  info: INITIAL_HELPER_INFO,
  job: null,
};

interface HelperAnim {
  clock: number;
  rotor: number;
  blend: HelperBlend;
  lastMood: HelperMood;
  camPos: [number, number, number];
}

function createHelperAnim(): HelperAnim {
  return {
    clock: 0,
    rotor: 0,
    blend: createHelperBlend(),
    lastMood: "idle",
    camPos: [7.924, 15.007, 18.003],
  };
}

function syncHelperRig(
  rig: HelperRig,
  mats: HelperMats,
  anim: HelperAnim,
  hitMesh: THREE.Mesh | null,
  state: FactoryState,
  helper: HelperState,
  reduced: boolean,
  dt: number,
  snap: boolean,
  nowMs: number,
): HelperMood {
  const mood = helperMoodAt(helper, nowMs);
  const pose = computeHelperPose(
    mood,
    anim.clock,
    reduced,
    helper.job?.id ?? null,
    state,
    anim.camPos,
    CAM_TARGET,
  );
  if (!snap) anim.rotor += pose.spinRate * dt;
  applyHelperBlend(anim.blend, pose, dt, snap);
  rig.applyPose(anim.blend, pose, anim.rotor, mats, snap);
  if (hitMesh) {
    hitMesh.position.set(anim.blend.x, anim.blend.y, anim.blend.z);
    hitMesh.scale.setScalar(anim.blend.scale);
  }
  return mood;
}

/** Decorative AI helper character with desk, chair, and mood-driven poses. */
export function Helper({
  state,
  paused,
  reduced = false,
  theme,
  helper = DEFAULT_HELPER,
  onHover,
  onMoodChange,
}: {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  theme: WorkerTheme;
  helper?: HelperState;
  onHover?: (over: boolean, x: number, y: number, mood: HelperMood) => void;
  onMoodChange?: (mood: HelperMood) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const rig = useMemo(() => buildHelperRig(), []);
  const mats = useMemo(() => createHelperMats(theme), [theme]);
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
  const animRef = useRef<HelperAnim | null>(null);
  const latestRef = useRef({ state, helper, reduced, onHover, onMoodChange });

  useEffect(() => {
    latestRef.current = { state, helper, reduced, onHover, onMoodChange };
  });

  useEffect(() => () => rig.dispose(), [rig]);
  useEffect(() => () => mats.dispose(), [mats]);
  useEffect(() => () => hitGeo.dispose(), [hitGeo]);
  useEffect(() => () => hitMat.dispose(), [hitMat]);

  useEffect(() => {
    const anim = (animRef.current ??= createHelperAnim());
    rig.applyMats(mats);
    anim.camPos[0] = camera.position.x;
    anim.camPos[1] = camera.position.y;
    anim.camPos[2] = camera.position.z;

    const timers: number[] = [];
    const runStaticSync = () => {
      const now = Date.now();
      const mood = syncHelperRig(
        rig,
        mats,
        anim,
        hitRef.current,
        state,
        helper,
        reduced,
        0,
        true,
        now,
      );
      if (mood !== anim.lastMood) {
        anim.lastMood = mood;
        timers.push(window.setTimeout(() => onMoodChange?.(mood), 0));
      }
      invalidate();
      return now;
    };

    if (paused || reduced) {
      const now = runStaticSync();
      // When demand-paused, wake up when a timed job or answer linger expires.
      if (paused) {
        const deadlines: number[] = [];
        if (helper.job) deadlines.push(helper.job.at + JOB_DURATION_MS);
        if (helper.info.answeredAt !== null) {
          deadlines.push(helper.info.answeredAt + ANSWER_LINGER_MS);
        }
        const nextDelay = deadlines
          .map((t) => t - now)
          .filter((ms) => ms > 0)
          .sort((a, b) => a - b)[0];
        if (nextDelay !== undefined) {
          timers.push(
            window.setTimeout(() => {
              runStaticSync();
            }, nextDelay + 25),
          );
        }
      }
    } else {
      invalidate();
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [
    rig,
    mats,
    state,
    helper,
    paused,
    reduced,
    camera,
    invalidate,
    onMoodChange,
  ]);

  useFrame(({ camera: cam }, delta) => {
    if (paused) return;
    const anim = (animRef.current ??= createHelperAnim());
    const dt = Math.min(delta, 0.1);
    const {
      state: curState,
      helper: curHelper,
      reduced: curReduced,
      onMoodChange: emitMood,
    } = latestRef.current;
    anim.clock += dt;
    anim.camPos[0] = cam.position.x;
    anim.camPos[1] = cam.position.y;
    anim.camPos[2] = cam.position.z;

    const mood = syncHelperRig(
      rig,
      mats,
      anim,
      hitRef.current,
      curState,
      curHelper,
      curReduced,
      dt,
      curReduced,
      Date.now(),
    );
    if (mood !== anim.lastMood) {
      anim.lastMood = mood;
      emitMood?.(mood);
    }
  });

  return (
    <>
      <primitive object={rig.scene} dispose={null} />
      <mesh
        ref={hitRef}
        geometry={hitGeo}
        material={hitMat}
        position={[DESK_POS.x, DESK_HOVER_Y, DESK_POS.z]}
        scale={HELPER_SCALE}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (e.nativeEvent.pointerType === "touch") return;
          const { helper: curHelper, onHover: emitHover } = latestRef.current;
          const mood = helperMoodAt(curHelper, Date.now());
          emitHover?.(true, e.nativeEvent.clientX, e.nativeEvent.clientY, mood);
        }}
        onPointerOut={() => {
          const mood = animRef.current?.lastMood ?? "idle";
          latestRef.current.onHover?.(false, 0, 0, mood);
        }}
      />
    </>
  );
}
