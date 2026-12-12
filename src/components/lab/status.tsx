import type { Status } from "@/lib/lab/detector";
import type { StationState } from "@/lib/factory/factory";

export const STATUS_TEXT: Record<Status, string> = {
  healthy: "Normal",
  drifting: "Warning",
  faulty: "Fault",
};

export const STATUS_COLOR: Record<Status, string> = {
  healthy: "text-ok",
  drifting: "text-warn",
  faulty: "text-fault",
};

/** Plain words for where a station is in the flow. */
export function flowText(st: StationState): string {
  if (st.flow === "stopped") {
    if (st.stopReason === "repair") return "Under repair";
    if (st.stopReason === "tripped") return "Stopped itself for safety";
    return "Stopped by a jam";
  }
  if (st.flow === "starved") {
    return st.spec.id === "palletizer"
      ? "Waiting for boxes"
      : "Waiting for bottles";
  }
  if (st.flow === "blocked") {
    return st.spec.id === "palletizer"
      ? "Waiting for an empty pallet"
      : "Blocked by the next station";
  }
  return "Running";
}

/** Status is shown by shape as well as color and word: circle, triangle, square. */
export function StatusMark({ status }: { status: Status }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
      className={`inline-block shrink-0 ${STATUS_COLOR[status]}`}
    >
      {status === "healthy" && (
        <circle cx="5" cy="5" r="4.5" fill="currentColor" />
      )}
      {status === "drifting" && (
        <path d="M5 0.5 9.5 9.5H0.5Z" fill="currentColor" />
      )}
      {status === "faulty" && (
        <rect x="0.5" y="0.5" width="9" height="9" fill="currentColor" />
      )}
    </svg>
  );
}
