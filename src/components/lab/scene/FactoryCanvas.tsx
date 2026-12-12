"use client";

import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import * as THREE from "three";
import {
  getStationById,
  type FactoryState,
  type FaultKind,
  type StationId,
} from "../../../lib/factory/factory";
import { Bottles } from "./Bottles";
import { Forklift } from "./Forklift";
import { HoverCard, clampOverlay, type HoverTarget } from "./HoverCard";
import { StationMenu } from "./StationMenu";
import { Stations } from "./Stations";
import { ROBOT_L1, ROBOT_SH_Y } from "./RobotPalletizer";
import { LIGHT_MOUNT } from "./stationSpecs";
import { Worker } from "./Worker";
import { computeOrthoZoom, stationX } from "./layout";

export interface FactoryCanvasProps {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  selectedId: StationId | null;
  theme: "light" | "dark";
  onSelect?: (id: StationId) => void;
  onBreak?: (id: StationId, kind: FaultKind) => void;
  onRepairAt?: (id: StationId) => void;
}

const DEG = Math.PI / 180;
const TARGET: [number, number, number] = [0.65, 0.9, 0];
const CAM_POS: [number, number, number] = [7.924, 15.007, 18.003];
const FLOOR_COLOR = { light: "#f4f4f2", dark: "#181818" } as const;
const CARD_OFFSET = 12;
const COARSE = "(pointer: coarse)";

function subscribeCoarse(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function SceneRig({ theme }: { theme: "light" | "dark" }) {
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
      camRef.current?.lookAt(...TARGET);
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

/** Gap between the stack light's top lamp and the name pill, in scene units. */
const LABEL_GAP = 0.32;
/** The robot arm at rest stands above its short stack light, so the pill never sits lower than this. */
const LABEL_MIN_Y = ROBOT_SH_Y + ROBOT_L1 + 0.1;

/** Keeps the HTML name pill above the selected machine's stack light, so the lamp stays visible. (drei's Html stayed empty under React 19.3.) */
function LabelTracker({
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

interface MenuState {
  readonly id: StationId;
  readonly x: number;
  readonly y: number;
  readonly seq: number;
}

/** Decorative 3D view of the five-station bottling line with hover cards and context actions. */
export default function FactoryCanvas(props: FactoryCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const placedBoxRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0 });

  const [hoveredStation, setHoveredStation] = useState<StationId | null>(null);
  const [workerHovered, setWorkerHovered] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);

  const placeLabel = useCallback((x: number, y: number) => {
    if (labelRef.current)
      labelRef.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }, []);

  const syncCardPosition = useCallback(() => {
    const card = cardRef.current;
    const wrap = wrapperRef.current;
    if (!card || !wrap) return;
    const pos = clampOverlay(
      pointerRef.current.x,
      pointerRef.current.y,
      card.offsetWidth,
      card.offsetHeight,
      wrap.clientWidth,
      wrap.clientHeight,
      CARD_OFFSET,
      CARD_OFFSET,
    );
    card.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
  }, []);

  const setPointerFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      pointerRef.current = { x, y };
      return { x, y };
    },
    [],
  );

  const handleStationHover = useCallback(
    (id: StationId, over: boolean, clientX: number, clientY: number) => {
      if (over) {
        setPointerFromClient(clientX, clientY);
        setHoveredStation(id);
      } else {
        setHoveredStation((prev) => (prev === id ? null : prev));
      }
    },
    [setPointerFromClient],
  );

  const handleWorkerHover = useCallback(
    (over: boolean, clientX: number, clientY: number) => {
      if (over) setPointerFromClient(clientX, clientY);
      setWorkerHovered(over);
    },
    [setPointerFromClient],
  );

  const openMenu = useCallback(
    (id: StationId, clientX: number, clientY: number) => {
      const local = setPointerFromClient(clientX, clientY);
      if (!local) return;
      setHoveredStation(null);
      setWorkerHovered(false);
      setMenu((prev) => ({
        id,
        x: local.x,
        y: local.y,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [setPointerFromClient],
  );

  const closeMenu = useCallback((restoreFocus = true) => {
    setMenu(null);
    if (restoreFocus) wrapperRef.current?.focus({ preventScroll: true });
  }, []);

  const hoverTarget: HoverTarget | null = menu
    ? null
    : workerHovered
      ? { kind: "worker" }
      : hoveredStation
        ? { kind: "station", id: hoveredStation }
        : null;

  const index = props.state.stations.findIndex(
    (s) => s.spec.id === props.selectedId,
  );
  const menuStation = menu ? getStationById(props.state, menu.id) : undefined;

  return (
    <div
      ref={wrapperRef}
      tabIndex={-1}
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        setPointerFromClient(e.clientX, e.clientY);
        syncCardPosition();
      }}
      onPointerLeave={() => {
        setHoveredStation(null);
        setWorkerHovered(false);
      }}
      className="relative h-full w-full rounded-2xl"
    >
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
          <Stations
            state={props.state}
            paused={props.paused}
            reduced={props.reduced}
            selectedId={props.selectedId}
            hoveredId={menu || workerHovered ? null : hoveredStation}
            theme={props.theme}
            placedBoxRef={placedBoxRef}
            onSelect={props.onSelect}
            onHoverStation={handleStationHover}
            onMenuOpen={openMenu}
          />
          <Forklift
            state={props.state}
            paused={props.paused}
            reduced={props.reduced}
            theme={props.theme}
            placedBoxRef={placedBoxRef}
          />
          <Bottles state={props.state} paused={props.paused} />
          <Worker
            state={props.state}
            paused={props.paused}
            theme={props.theme}
            onHover={handleWorkerHover}
          />
          <LabelTracker
            index={index}
            id={props.state.stations[index]?.spec.id}
            place={placeLabel}
          />
        </Canvas>
        {index >= 0 && (
          <span
            ref={labelRef}
            className="pointer-events-none absolute top-0 left-0 rounded-full bg-ink px-3 py-1 text-pill font-medium whitespace-nowrap text-bg"
          >
            {props.state.stations[index]?.spec.name}
          </span>
        )}
      </div>
      {hoverTarget && (
        <HoverCard
          state={props.state}
          target={hoverTarget}
          cardRef={cardRef}
          syncPosition={syncCardPosition}
        />
      )}
      {menu && menuStation && (
        <StationMenu
          station={menuStation}
          x={menu.x}
          y={menu.y}
          openSeq={menu.seq}
          wrapperRef={wrapperRef}
          onSelect={(id) => props.onSelect?.(id)}
          onBreak={(id, kind) => props.onBreak?.(id, kind)}
          onRepair={(id) => props.onRepairAt?.(id)}
          onClose={closeMenu}
        />
      )}
    </div>
  );
}
