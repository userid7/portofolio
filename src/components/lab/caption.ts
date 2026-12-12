import {
  TICK_SECONDS,
  explainStation,
  type FactoryState,
} from "../../lib/factory/factory";
import type { Status } from "../../lib/lab/detector";

/** How long "Repair done" stays in the caption after a repair finishes. */
const DONE_SECONDS = 4;

export interface Caption {
  text: string;
  status: Status;
}

/** One plain line about the most important thing happening on the line right now. */
export function lineCaption(s: FactoryState): Caption {
  const repairing = s.stations.find((st) => st.stopReason === "repair");
  if (repairing) {
    const left = Math.ceil(repairing.repairTicksLeft * TICK_SECONDS);
    return {
      text: `${repairing.spec.name} is being repaired. ${left} s to go.`,
      status: "drifting",
    };
  }
  const i = s.stations.findIndex((st) => st.flow === "stopped");
  const stopped = s.stations[i];
  if (stopped) {
    const why =
      stopped.stopReason === "tripped"
        ? "stopped itself for safety"
        : "is jammed";
    const effect =
      i === 0
        ? "No new bottles are coming in."
        : "Bottles are piling up behind it.";
    return { text: `${stopped.spec.name} ${why}. ${effect}`, status: "faulty" };
  }
  // Checked before status: the detector still reads "fault" for a few ticks after a repair.
  const last = s.events.at(-1);
  if (
    last?.kind === "repaired" &&
    (s.tick - last.tick) * TICK_SECONDS < DONE_SECONDS
  )
    return { text: "Repair done. The line is catching up.", status: "healthy" };
  const worst =
    s.stations.find((st) => st.status === "faulty") ??
    s.stations.find((st) => st.status === "drifting");
  if (worst) {
    // explainStation opens with the symptom: "Capper is shaking more than usual, so ..."
    const symptom = `${explainStation(worst).split(",")[0]}.`;
    return worst.status === "faulty"
      ? { text: `${symptom} It will stop itself soon.`, status: "faulty" }
      : { text: symptom, status: "drifting" };
  }
  return { text: "The line is running normally.", status: "healthy" };
}
