"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  TICK_SECONDS,
  type FaultKind,
  type StationId,
  type StationState,
} from "../../../lib/factory/factory";
import { mainAction } from "../OperatorPanel";
import { clampOverlay } from "./HoverCard";

interface MenuItem {
  readonly label: string;
  readonly disabled: boolean;
  readonly onActivate?: () => void;
}

interface Props {
  station: StationState;
  x: number;
  y: number;
  openSeq: number;
  wrapperRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: StationId) => void;
  onBreak: (id: StationId, kind: FaultKind) => void;
  onRepair: (id: StationId) => void;
  onClose: (restoreFocus: boolean) => void;
}

const INTERACTIVE_SELECTOR =
  "button, a, input, select, textarea, summary, [tabindex]";

/** Pointer-triggered context menu for a single machine inside the 3D view. */
export function StationMenu({
  station,
  x,
  y,
  openSeq,
  wrapperRef,
  onSelect,
  onBreak,
  onRepair,
  onClose,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const id = station.spec.id;
  const action = mainAction(station);

  const items: MenuItem[] = [];
  if (action === "break") {
    items.push(
      {
        label: "Break with bearing wear",
        disabled: false,
        onActivate: () => onBreak(id, "bearing"),
      },
      {
        label: "Break with overheating",
        disabled: false,
        onActivate: () => onBreak(id, "overheating"),
      },
      {
        label: "Break with jam",
        disabled: false,
        onActivate: () => onBreak(id, "jam"),
      },
    );
  } else if (action === "repair") {
    items.push({
      label: `Repair the ${station.spec.name}`,
      disabled: false,
      onActivate: () => onRepair(id),
    });
  } else {
    items.push({
      label: `Repairing, ${Math.ceil(station.repairTicksLeft * TICK_SECONDS)} s to go`,
      disabled: true,
    });
  }
  items.push({
    label: "Show details",
    disabled: false,
    onActivate: () => onSelect(id),
  });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const wrap = wrapperRef.current;
    if (!menu || !wrap) return;
    const pos = clampOverlay(
      x,
      y,
      menu.offsetWidth,
      menu.offsetHeight,
      wrap.clientWidth,
      wrap.clientHeight,
      0,
      0,
    );
    menu.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
  }, [x, y, wrapperRef, action]);

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLButtonElement>(
      'button[role="menuitem"]:not(:disabled)',
    );
    first?.focus({ preventScroll: true });
  }, [id, openSeq]);

  useEffect(() => {
    const onDocPointerDown = (e: PointerEvent) => {
      const menu = menuRef.current;
      if (!menu || !(e.target instanceof Node) || menu.contains(e.target)) {
        return;
      }
      const inWrapper = wrapperRef.current?.contains(e.target) ?? false;
      const onInteractive =
        e.target instanceof Element &&
        e.target.closest(INTERACTIVE_SELECTOR) !== null;
      onClose(inWrapper || !onInteractive);
    };
    document.addEventListener("pointerdown", onDocPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onDocPointerDown, true);
  }, [wrapperRef, onClose]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      onClose(true);
      return;
    }
    const enabled = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not(:disabled)',
      ) ?? [],
    );
    if (enabled.length === 0) return;
    const idx =
      document.activeElement instanceof HTMLButtonElement
        ? enabled.indexOf(document.activeElement)
        : -1;
    let next: number | null = null;
    if (e.key === "ArrowDown") next = idx < 0 ? 0 : (idx + 1) % enabled.length;
    else if (e.key === "ArrowUp")
      next =
        idx < 0
          ? enabled.length - 1
          : (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    if (next !== null) {
      e.preventDefault();
      enabled[next]?.focus({ preventScroll: true });
    }
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${station.spec.name} actions`}
      onKeyDown={handleKeyDown}
      className="absolute top-0 left-0 z-20 min-w-52 max-w-[calc(100%-16px)] rounded-2xl border border-rule bg-bg py-1 text-small text-ink"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          aria-disabled={item.disabled || undefined}
          onClick={() => {
            if (item.disabled) return;
            item.onActivate?.();
            onClose(true);
          }}
          className="flex min-h-11 w-full cursor-pointer items-center px-4 text-left hover:bg-band focus:bg-band focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-bg"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
