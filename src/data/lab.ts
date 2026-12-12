/** Copy for The Lab section. The demo itself lives in src/components/lab. */
import type { FaultKind, StationId } from "@/lib/factory/factory";

export const lab: {
  title: string;
  note: string;
  steps: readonly (readonly [string, string])[];
  stationRoles: Record<StationId, string>;
  faultHints: Record<FaultKind, string>;
  canvasHint: string;
  canvasHintTouch: string;
  aiPrivacy: string;
  diagramDescription: string;
} = {
  title: "A small factory you can break",
  note: "The line is simulated in your browser with no real machines. Only questions you send in Ask the line leave the page.",
  /** Three steps for a first-time visitor, shown above the demo. */
  steps: [
    ["Pick a machine.", "Click it in the picture or in the list."],
    ["Break it.", "Choose a fault and press Break. Watch the bottles pile up."],
    ["Fix it.", "Press Repair. The worker fixes it in 8 seconds."],
  ],
  /** One line per machine, in plain words. */
  stationRoles: {
    filler: "Fills empty bottles",
    capper: "Puts the caps on",
    inspection: "Rejects bad ones",
    packer: "Boxes them",
    palletizer: "Stacks the boxes on a pallet",
  },
  /** What each fault does, shown with the fault buttons. */
  faultHints: {
    bearing: "Shakes more and more",
    overheating: "Gets hotter",
    jam: "Stops dead",
  },
  /** Short interaction hint shown beneath the 3D counters. */
  canvasHint:
    "Click a machine to pick it, right-click for actions, drag to turn the view.",
  canvasHintTouch: "Tap a machine to pick it, press and hold for actions.",
  /** Shown next to the AI ask bar. */
  aiPrivacy:
    "Questions to the AI go to Google Gemini, which may use them to improve its products. Don't type personal information.",
  /** Text alternative for the 3D view and the 2D fallback drawing. */
  diagramDescription:
    "A drawing of a bottling line: a plain entry belt, filler, capper, vision inspection with a reject bin, case packer, and a robot palletizer beside a pallet and forklift lane. Bottles move through the first four stations, boxes ride the outfeed belt to the robot, and a forklift swaps full pallets for empty ones while a worker walks the line, reacts to alarms and carries out repairs.",
};
