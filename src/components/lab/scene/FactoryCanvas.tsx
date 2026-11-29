"use client";

import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { FactoryState, StationId } from "../../../lib/factory/factory";
import { Bottles } from "./Bottles";
import { computeOrthoZoom } from "./layout";
import { Stations } from "./Stations";

export interface FactoryCanvasProps {
  state: FactoryState;
  paused: boolean;
  selectedId: StationId | null;
  theme: "light" | "dark";
}

const DEG = Math.PI / 180;
const TARGET: [number, number, number] = [0.35, 0.9, 0];
const CAM_POS: [number, number, number] = [7.624, 15.007, 18.003];
const FLOOR_COLOR = { light: "#f4f4f2", dark: "#181818" } as const;

function SceneRig({ theme }: { theme: "light" | "dark" }) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const zoom = computeOrthoZoom(size.width, size.height);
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
    // Allow vertical touch scrolling over the canvas while drag orbits horizontally.
    el.style.touchAction = "pan-y";
    return () => {
      el.style.touchAction = "auto";
    };
  }, [get]);

  return (
    <>
      <OrthographicCamera
        makeDefault
        position={CAM_POS}
        near={0.1}
        far={100}
        zoom={zoom}
      />
      <OrbitControls
        makeDefault
        target={TARGET}
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minAzimuthAngle={-25 * DEG}
        maxAzimuthAngle={25 * DEG}
        minPolarAngle={35 * DEG}
        maxPolarAngle={65 * DEG}
      />
      <mesh
        geometry={floorGeo}
        material={floorMat}
        position={[0, -0.004, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </>
  );
}

/** Decorative 3D view of the five-station bottling line. */
export default function FactoryCanvas(props: FactoryCanvasProps) {
  return (
    <div className="h-full w-full" aria-hidden="true">
      <Canvas
        orthographic
        flat
        shadows={false}
        dpr={[1, 1.5]}
        frameloop={props.paused ? "demand" : "always"}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={1.9} />
        <directionalLight position={[10, 16, 12]} intensity={1.6} />
        <SceneRig theme={props.theme} />
        <Stations {...props} />
        <Bottles state={props.state} paused={props.paused} />
      </Canvas>
    </div>
  );
}
