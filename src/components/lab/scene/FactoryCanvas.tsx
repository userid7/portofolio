"use client";

import { Canvas } from "@react-three/fiber";
import { useCallback, useRef, useState } from "react";
import {
  getStationById,
  type FactoryState,
  type FaultKind,
  type StationId,
} from "../../../lib/factory/factory";
import type { HelperMood, HelperState } from "../../../lib/lab/helper";
import { Bottles } from "./Bottles";
import { Forklift } from "./Forklift";
import { Helper } from "./Helper";
import { HoverCard, clampOverlay, type HoverTarget } from "./HoverCard";
import { LabelTracker, SceneRig } from "./SceneRig";
import { StationMenu } from "./StationMenu";
import { Stations } from "./Stations";
import { Worker } from "./Worker";

export interface FactoryCanvasProps {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  selectedId: StationId | null;
  theme: "light" | "dark";
  helper?: HelperState;
  onSelect?: (id: StationId) => void;
  onBreak?: (id: StationId, kind: FaultKind) => void;
  onRepairAt?: (id: StationId) => void;
}

const CARD_OFFSET = 12;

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
  const [helperHovered, setHelperHovered] = useState(false);
  const [helperMood, setHelperMood] = useState<HelperMood>("idle");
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

  const handleHelperHover = useCallback(
    (over: boolean, clientX: number, clientY: number, mood: HelperMood) => {
      if (over) {
        setPointerFromClient(clientX, clientY);
        setHelperMood(mood);
      }
      setHelperHovered(over);
    },
    [setPointerFromClient],
  );

  const openMenu = useCallback(
    (id: StationId, clientX: number, clientY: number) => {
      const local = setPointerFromClient(clientX, clientY);
      if (!local) return;
      setHoveredStation(null);
      setWorkerHovered(false);
      setHelperHovered(false);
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
    : helperHovered
      ? { kind: "helper", mood: helperMood }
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
        setHelperHovered(false);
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
            hoveredId={
              menu || workerHovered || helperHovered ? null : hoveredStation
            }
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
          <Helper
            state={props.state}
            paused={props.paused}
            reduced={props.reduced}
            theme={props.theme}
            helper={props.helper}
            onHover={handleHelperHover}
            onMoodChange={setHelperMood}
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
