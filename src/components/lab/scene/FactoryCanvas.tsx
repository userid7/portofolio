"use client";

import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FactoryState, StationId } from "../../../lib/factory/factory";
import { Bottles } from "./Bottles";
import { computeOrthoZoom, stationX } from "./layout";
import { Stations } from "./Stations";
import { Worker } from "./Worker";

export interface FactoryCanvasProps {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  selectedId: StationId | null;
  theme: "light" | "dark";
  onSelect?: (id: StationId) => void;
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

const LABEL_Y = 2.35;

/** Keeps the HTML name pill above the selected machine. (drei's Html stayed empty under React 19.3.) */
function LabelTracker({
  index,
  place,
}: {
  index: number;
  place: (x: number, y: number) => void;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    if (index < 0) return;
    v.set(stationX(index), LABEL_Y, 0).project(camera);
    place(((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height);
  });
  return null;
}

/** Decorative 3D view of the five-station bottling line. */
export default function FactoryCanvas(props: FactoryCanvasProps) {
  const label = useRef<HTMLSpanElement>(null);
  const place = (x: number, y: number) => {
    if (label.current)
      label.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  };
  const index = props.state.stations.findIndex(
    (s) => s.spec.id === props.selectedId,
  );
  return (
    <div className="relative h-full w-full" aria-hidden="true">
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
        <Worker state={props.state} paused={props.paused} theme={props.theme} />
        <LabelTracker index={index} place={place} />
      </Canvas>
      {index >= 0 && (
        <span
          ref={label}
          className="pointer-events-none absolute top-0 left-0 rounded-full bg-ink px-3 py-1 text-pill font-medium whitespace-nowrap text-bg"
        >
          {props.state.stations[index]?.spec.name}
        </span>
      )}
    </div>
  );
}
