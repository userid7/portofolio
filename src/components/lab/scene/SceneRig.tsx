"use client";

import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import type { StationId } from "../../../lib/factory/factory";
import { ROBOT_L1, ROBOT_SH_Y } from "./RobotPalletizer";
import { CAM_POS, CAM_TARGET, computeOrthoZoom, stationX } from "./layout";
import { LIGHT_MOUNT } from "./stationSpecs";

const DEG = Math.PI / 180;
const FLOOR_COLOR = { light: "#f4f4f2", dark: "#181818" } as const;
const COARSE = "(pointer: coarse)";

/** Gap between the stack light's top lamp and the name pill, in scene units. */
const LABEL_GAP = 0.32;
/** The robot arm at rest stands above its short stack light, so the pill never sits lower than this. */
const LABEL_MIN_Y = ROBOT_SH_Y + ROBOT_L1 + 0.1;

function subscribeCoarse(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Fixed orthographic camera, limited mouse orbit, and theme-matched floor plane. */
export function SceneRig({ theme }: { theme: "light" | "dark" }) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const zoom = computeOrthoZoom(size.width, size.height);
  // Touch screens get no orbit: a swipe over the picture must scroll the page.
  const coarse = useSyncExternalStore(
    subscribeCoarse,
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
  const camRef = useRef<THREE.OrthographicCamera>(null);
  const floorGeo = useMemo(() => new THREE.PlaneGeometry(60, 60), []);
  const floorMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: FLOOR_COLOR[theme] }),
    [theme],
  );

  useEffect(() => () => floorGeo.dispose(), [floorGeo]);
  useEffect(() => () => floorMat.dispose(), [floorMat]);
  useEffect(() => invalidate(), [zoom, theme, invalidate]);

  useEffect(() => {
    const { events, gl } = get();
    const el =
      events.connected instanceof HTMLElement
        ? events.connected
        : gl.domElement;
    el.style.touchAction = coarse ? "pan-y" : "none";
    if (coarse) {
      camRef.current?.lookAt(...CAM_TARGET);
      invalidate();
    }
    return () => {
      el.style.touchAction = "auto";
    };
  }, [get, coarse, invalidate]);

  return (
    <>
      <OrthographicCamera
        ref={camRef}
        makeDefault
        position={CAM_POS}
        near={0.1}
        far={100}
        zoom={zoom}
      />
      {!coarse && (
        <OrbitControls
          makeDefault
          target={CAM_TARGET}
          enableZoom={false}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minAzimuthAngle={-25 * DEG}
          maxAzimuthAngle={25 * DEG}
          minPolarAngle={35 * DEG}
          maxPolarAngle={65 * DEG}
        />
      )}
      <mesh
        geometry={floorGeo}
        material={floorMat}
        position={[0, -0.004, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </>
  );
}

/** Keeps the HTML name pill above the selected machine's stack light, so the lamp stays visible. (drei's Html stayed empty under React 19.3.) */
export function LabelTracker({
  index,
  id,
  place,
}: {
  index: number;
  id: StationId | undefined;
  place: (x: number, y: number) => void;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    if (index < 0 || !id) return;
    const { pos, h } = LIGHT_MOUNT[id];
    const y = Math.max(pos[1] + h, LABEL_MIN_Y) + LABEL_GAP;
    v.set(stationX(index) + pos[0], y, pos[2]).project(camera);
    place(((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height);
  });
  return null;
}
