"use client";

import { useLayoutEffect, type RefObject } from "react";
import { lab } from "../../../data/lab";
import {
  TICK_SECONDS,
  explainStation,
  getStationById,
  type FactoryState,
  type StationId,
  type StationState,
} from "../../../lib/factory/factory";
import { workerHoverText } from "../../../lib/lab/crew";
import { helperHoverText, type HelperMood } from "../../../lib/lab/helper";
import { STATUS_COLOR, STATUS_TEXT, StatusMark } from "../status";

export type HoverTarget =
  | { readonly kind: "station"; readonly id: StationId }
  | { readonly kind: "worker" }
  | { readonly kind: "helper"; readonly mood: HelperMood };

const WRAP_PAD = 8;

/** Keep an overlaid card or menu inside the canvas wrapper bounds. */
export function clampOverlay(
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  wrapW: number,
  wrapH: number,
  offsetX: number,
  offsetY: number,
): { x: number; y: number } {
  let left = x + offsetX;
  if (
    offsetX > 0 &&
    left + boxW > wrapW - WRAP_PAD &&
    x - offsetX - boxW >= WRAP_PAD
  ) {
    left = x - offsetX - boxW;
  }
  let top = y + offsetY;
  if (
    offsetY > 0 &&
    top + boxH > wrapH - WRAP_PAD &&
    y - offsetY - boxH >= WRAP_PAD
  ) {
    top = y - offsetY - boxH;
  }
  return {
    x: Math.min(
      Math.max(WRAP_PAD, left),
      Math.max(WRAP_PAD, wrapW - boxW - WRAP_PAD),
    ),
    y: Math.min(
      Math.max(WRAP_PAD, top),
      Math.max(WRAP_PAD, wrapH - boxH - WRAP_PAD),
    ),
  };
}

/** Optional plain symptom or stop reason shown on a hovered machine card. */
export function stationHoverDetail(st: StationState): string | null {
  if (st.stopReason === "repair") {
    return `Being repaired, ${Math.ceil(st.repairTicksLeft * TICK_SECONDS)} s to go`;
  }
  if (st.stopReason === "jam") return "Jammed";
  if (st.stopReason === "tripped") return "Stopped itself for safety";
  if (st.status !== "healthy") return `${explainStation(st).split(",")[0]}.`;
  return null;
}

interface Props {
  state: FactoryState;
  target: HoverTarget;
  cardRef: RefObject<HTMLDivElement | null>;
  syncPosition: () => void;
}

/** Decorative hover readout near the pointer for a machine, worker, or AI helper. */
export function HoverCard({ state, target, cardRef, syncPosition }: Props) {
  useLayoutEffect(syncPosition, [target, state, syncPosition]);

  if (target.kind === "worker" || target.kind === "helper") {
    const title = target.kind === "worker" ? "Worker" : "AI helper";
    const line =
      target.kind === "worker"
        ? workerHoverText(state)
        : helperHoverText(target.mood);
    return (
      <div
        ref={cardRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-10 w-max max-w-60 rounded-2xl border border-rule bg-bg px-3 py-2 text-small text-ink"
      >
        <p className="font-medium">{title}</p>
        <p className="text-muted">{line}</p>
      </div>
    );
  }

  const st = getStationById(state, target.id);
  if (!st) return null;
  const detail = stationHoverDetail(st);

  return (
    <div
      ref={cardRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-10 w-max max-w-60 rounded-2xl border border-rule bg-bg px-3 py-2 text-small text-ink"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{st.spec.name}</span>
        <span
          className={`flex items-center gap-1.5 ${STATUS_COLOR[st.status]}`}
        >
          <StatusMark status={st.status} />
          {STATUS_TEXT[st.status]}
        </span>
      </div>
      <p className="text-muted">{lab.stationRoles[st.spec.id]}</p>
      {detail && <p className="mt-1">{detail}</p>}
    </div>
  );
}
