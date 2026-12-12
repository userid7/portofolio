import { THRESHOLDS } from "@/lib/lab/detector";
import { SENSORS, SENSOR_INFO } from "@/lib/lab/machines";
import { classify } from "@/lib/lab/detector";
import {
  FAULT_KINDS,
  TICK_SECONDS,
  explainStation,
  type FactoryState,
  type FaultKind,
  type StationId,
  type StationState,
} from "@/lib/factory/factory";
import { lab } from "@/data/lab";
import { STATUS_COLOR, STATUS_TEXT, StatusMark, flowText } from "./status";

const FAULT_LABEL: Record<FaultKind, string> = {
  bearing: "Bearing wear",
  overheating: "Overheating",
  jam: "Jam",
};

const STATUS_FILL = {
  healthy: "bg-ok",
  drifting: "bg-warn",
  faulty: "bg-fault",
};

/** The health track runs past the fault line so a fault still has room to grow. */
const HEALTH_MAX = THRESHOLDS.faulty * 1.5;
const at = (score: number) =>
  `${(Math.min(score, HEALTH_MAX) / HEALTH_MAX) * 100}%`;

export function clock(tick: number): string {
  const s = Math.floor(tick * TICK_SECONDS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** What the one main button does for this machine right now. */
export function mainAction(st: StationState): "break" | "repair" | "repairing" {
  if (st.stopReason === "repair") return "repairing";
  if (st.fault || st.stopReason || st.status !== "healthy") return "repair";
  return "break";
}

interface Props {
  state: FactoryState;
  selectedId: StationId;
  fault: FaultKind;
  running: boolean;
  playing: boolean;
  feedback: string;
  onSelect: (id: StationId) => void;
  onFault: (kind: FaultKind) => void;
  onInject: () => void;
  onRepair: () => void;
  onSpeed: (percent: number) => void;
  onPlay: () => void;
}

/** The open station: its health, the fault choice and the one main button. */
function StationControls({ st, ...p }: Props & { st: StationState }) {
  const action = mainAction(st);
  return (
    <div className="border-t border-rule bg-bg px-4 pt-3 pb-4">
      <p className="text-muted">{flowText(st)}.</p>

      <p id="lab-health" className="mt-4">
        Health
      </p>
      <div
        role="meter"
        aria-labelledby="lab-health"
        aria-valuemin={0}
        aria-valuemax={HEALTH_MAX}
        aria-valuenow={Number(Math.min(st.score, HEALTH_MAX).toFixed(1))}
        aria-valuetext={STATUS_TEXT[st.status]}
        className="relative mt-2 h-1.5 rounded-full bg-rule"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${STATUS_FILL[st.status]}`}
          style={{ width: at(st.score) }}
        />
        {[THRESHOLDS.drifting, THRESHOLDS.faulty].map((t) => (
          <span
            key={t}
            className="absolute -top-1 h-3.5 w-px bg-ink"
            style={{ left: at(t) }}
          />
        ))}
      </div>
      <div aria-hidden="true" className="relative mt-1 h-5 text-muted">
        <span
          className="absolute -translate-x-1/2"
          style={{ left: at(THRESHOLDS.drifting) }}
        >
          warning
        </span>
        <span
          className="absolute -translate-x-1/2"
          style={{ left: at(THRESHOLDS.faulty) }}
        >
          fault
        </span>
      </div>

      {action === "break" ? (
        <fieldset className="mt-3">
          <legend>Break it with</legend>
          <div className="mt-1">
            {FAULT_KINDS.map((k) => (
              <label
                key={k}
                className="flex min-h-11 cursor-pointer items-center gap-3"
              >
                <input
                  type="radio"
                  name="lab-fault"
                  value={k}
                  checked={p.fault === k}
                  onChange={() => p.onFault(k)}
                  className="size-4 accent-[var(--text)]"
                />
                <span>
                  {FAULT_LABEL[k]}
                  <span className="text-muted"> · {lab.faultHints[k]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="mt-3 text-muted">
          {action === "repair"
            ? "It needs a repair before you can break it again."
            : "The worker is fixing it."}
        </p>
      )}

      <button
        type="button"
        disabled={action === "repairing"}
        onClick={action === "break" ? p.onInject : p.onRepair}
        className="btn btn-primary mt-3 w-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        {action === "break" && `Break the ${st.spec.name}`}
        {action === "repair" && `Repair the ${st.spec.name}`}
        {action === "repairing" &&
          `Repairing, ${Math.ceil(st.repairTicksLeft * TICK_SECONDS)} s to go`}
      </button>
      <p className="mt-2 min-h-5 text-muted" role="status">
        {p.feedback}
      </p>
    </div>
  );
}

export function OperatorPanel(p: Props) {
  const st = p.state.stations.find((s) => s.spec.id === p.selectedId);
  if (!st) return null;
  const latest = st.readings.at(-1);

  return (
    <div className="flex flex-col gap-8 text-small">
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite">
          {p.running ? "Live" : "Paused"} {clock(p.state.tick)}
        </p>
        <button
          type="button"
          onClick={p.onPlay}
          aria-pressed={p.playing}
          className="btn btn-secondary min-w-24"
        >
          {p.playing ? "Pause" : "Play"}
        </button>
      </div>

      <section aria-labelledby="lab-stations">
        <h3 id="lab-stations" className="text-h3 font-medium">
          Stations
        </h3>
        <ul className="mt-3 border-b border-rule">
          {p.state.stations.map((s) => {
            const open = s.spec.id === p.selectedId;
            return (
              <li key={s.spec.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? "lab-controls" : undefined}
                  onClick={() => p.onSelect(s.spec.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 border-t border-rule px-4 text-left hover:bg-bg aria-expanded:bg-bg"
                >
                  <span className="py-2">
                    <span
                      id={open ? "lab-selected" : undefined}
                      className={`block ${open ? "font-medium" : ""}`}
                    >
                      {s.spec.name}
                    </span>
                    <span className="block text-muted">
                      {lab.stationRoles[s.spec.id]}
                    </span>
                  </span>
                  <span
                    className={`flex items-center gap-2 ${STATUS_COLOR[s.status]}`}
                  >
                    <StatusMark status={s.status} />
                    {STATUS_TEXT[s.status]}
                  </span>
                </button>
                {open && (
                  <div id="lab-controls">
                    <StationControls st={s} {...p} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="lab-log">
        <h3 id="lab-log" className="text-muted">
          What happened
        </h3>
        {/* role sits on a wrapper so the list keeps its list semantics */}
        <div role="log" aria-labelledby="lab-log">
          <ol className="mt-2">
            {p.state.events
              .slice(-3)
              .reverse()
              .map((e) => (
                <li
                  key={`${e.tick}-${e.kind}-${e.stationId ?? ""}-${e.message}`}
                  className="flex gap-3 border-t border-rule py-2"
                >
                  <span className="shrink-0 text-muted">{clock(e.tick)}</span>
                  {/* Status messages lead with the plain sentence; the numbers live in Details. */}
                  <span>
                    {(e.kind === "status_changed" &&
                      e.message.slice(0, e.message.indexOf(". ") + 1)) ||
                      e.message}
                  </span>
                </li>
              ))}
            {p.state.events.length === 0 && (
              <li className="border-t border-rule py-2 text-muted">
                Nothing yet. The line is running normally.
              </li>
            )}
          </ol>
        </div>
      </section>

      <details className="border-t border-rule">
        <summary className="flex min-h-11 cursor-pointer items-center text-muted hover:text-ink">
          Details for engineers
        </summary>
        <div className="mt-2 flex flex-col gap-5">
          {latest && (
            <dl>
              {SENSORS.map((s) => {
                const sensorStatus = classify(st.z[s]);
                return (
                  <div
                    key={s}
                    className="flex justify-between gap-3 border-t border-rule py-1.5"
                  >
                    <dt className="text-muted">
                      {st.spec.name} {SENSOR_INFO[s].label.toLowerCase()}
                    </dt>
                    <dd
                      className={`font-mono tabular-nums ${sensorStatus === "healthy" ? "" : STATUS_COLOR[sensorStatus]}`}
                    >
                      {latest[s].toFixed(s === "temperature" ? 1 : 2)}{" "}
                      {SENSOR_INFO[s].unit}
                    </dd>
                  </div>
                );
              })}
              <div className="flex justify-between gap-3 border-t border-rule py-1.5">
                <dt className="text-muted">How unusual</dt>
                <dd className="font-mono tabular-nums">
                  {st.score.toFixed(1)}{" "}
                  <span className="text-muted">
                    (warning at {THRESHOLDS.drifting}, fault at{" "}
                    {THRESHOLDS.faulty})
                  </span>
                </dd>
              </div>
            </dl>
          )}
          <p className="text-muted">{explainStation(st)}</p>
          <div>
            <label
              htmlFor="lab-speed"
              className="flex justify-between text-muted"
            >
              <span>Line speed</span>
              <span className="text-ink tabular-nums">
                {p.state.speedPercent}%
              </span>
            </label>
            <input
              id="lab-speed"
              type="range"
              min={50}
              max={120}
              step={10}
              value={p.state.speedPercent}
              onChange={(e) => p.onSpeed(Number(e.target.value))}
              className="mt-2 h-11 w-full accent-[var(--text)]"
            />
          </div>
        </div>
      </details>
    </div>
  );
}
