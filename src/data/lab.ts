/** Copy for The Lab section. The demo itself lives in src/components/lab. */
import type { FaultKind, StationId } from "@/lib/factory/factory";

export const lab: {
  title: string;
  note: string;
  steps: readonly (readonly [string, string])[];
  stationRoles: Record<StationId, string>;
  faultHints: Record<FaultKind, string>;
  diagramDescription: string;
  whyTitle: string;
  why: readonly string[];
} = {
  title: "A small factory you can break",
  note: "Everything here is simulated in your browser. No real machines, and nothing is sent anywhere.",
  /** Three steps for a first-time visitor, shown above the demo. */
  steps: [
    ["Pick a machine.", "Click it in the picture or in the list."],
    ["Break it.", "Choose a fault and press Inject. Watch the line back up."],
    ["Fix it.", "Press Send repair."],
  ],
  /** One line per machine, in plain words. */
  stationRoles: {
    infeed: "Brings empty bottles",
    filler: "Fills them",
    capper: "Puts the caps on",
    inspection: "Rejects bad ones",
    packer: "Boxes them",
  },
  /** What each fault does, shown with the fault buttons. */
  faultHints: {
    bearing: "Shakes more and more",
    overheating: "Gets hotter",
    jam: "Stops dead",
  },
  /** Text alternative for the 3D view and the 2D fallback drawing. */
  diagramDescription:
    "A drawing of a bottling line: infeed conveyor, filler, capper, vision inspection with a reject bin, and case packer, with bottles moving between them and a status light on each station. A small worker walks the line, reacts to alarms and carries out repairs.",
  whyTitle: "Why a small model",
  why: [
    "The detector learns each machine's normal readings from 60 healthy samples and keeps 6 numbers per machine, so it fits on the device next to the machine.",
    "It keeps working when the network does not, and it can check every reading instead of a sample.",
    "Its alarms are explainable: each one says which sensor moved and by how much.",
  ],
};
