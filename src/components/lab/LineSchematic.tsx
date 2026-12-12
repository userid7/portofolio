import type { FactoryState, StationId } from "@/lib/factory/factory";
import { STATUS_COLOR } from "./status";

const LABELS: Record<StationId, string> = {
  filler: "Filler",
  capper: "Capper",
  inspection: "Inspection",
  packer: "Case packer",
  palletizer: "Robot palletizer",
};

/** 2D fallback when WebGL is unavailable: five boxes in a row with status marks. */
export function LineSchematic({
  state,
  selectedId,
}: {
  state: FactoryState;
  selectedId: StationId | null;
}) {
  const w = 120;
  return (
    <svg
      viewBox={`0 0 ${state.stations.length * w + 20} 150`}
      className="h-full w-full text-ink"
      aria-hidden="true"
    >
      <line
        x1="10"
        x2={state.stations.length * w + 10}
        y1="100"
        y2="100"
        className="stroke-rule"
        strokeWidth="2"
      />
      {state.stations.map((st, i) => {
        const x = 20 + i * w;
        return (
          <g key={st.spec.id}>
            <rect
              x={x}
              y="60"
              width={w - 30}
              height="56"
              rx="6"
              fill="none"
              stroke="currentColor"
              strokeWidth={st.spec.id === selectedId ? 3 : 1.25}
            />
            <g
              transform={`translate(${x + (w - 30) / 2 - 7} 30)`}
              className={STATUS_COLOR[st.status]}
            >
              {st.status === "healthy" && (
                <circle cx="7" cy="7" r="7" fill="currentColor" />
              )}
              {st.status === "drifting" && (
                <path d="M7 0 14 14H0Z" fill="currentColor" />
              )}
              {st.status === "faulty" && (
                <rect width="14" height="14" fill="currentColor" />
              )}
            </g>
            <text
              x={x + (w - 30) / 2}
              y="138"
              textAnchor="middle"
              fontSize="13"
              fill="currentColor"
            >
              {LABELS[st.spec.id]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
