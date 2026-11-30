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
} from "@/lib/factory/factory";
import { lab } from "@/data/lab";
import { STATUS_COLOR, STATUS_TEXT, StatusMark, flowText } from "./status";

const FAULT_LABEL: Record<FaultKind, string> = {
  bearing: "Bearing wear",
  overheating: "Overheating",
  jam: "Jam",
};

function clock(tick: number): string {
  const s = Math.floor(tick * TICK_SECONDS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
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

export function OperatorPanel(p: Props) {
  const st = p.state.stations.find((s) => s.spec.id === p.selectedId);
  if (!st) return null;
  const latest = st.readings.at(-1);
  const pct = Math.min(st.score / THRESHOLDS.faulty, 1) * 100;

  return (
    <div className="flex flex-col gap-6 text-small">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono" aria-live="polite">
          {p.running ? "Live" : "Paused"} {clock(p.state.tick)}
        </p>
        <button
          type="button"
          onClick={p.onPlay}
          aria-pressed={p.playing}
          className="btn btn-primary min-w-24"
        >
          {p.playing ? "Pause" : "Play"}
        </button>
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Packed", p.state.packed],
          ["Rejected", p.state.rejected],
          ["Last minute", p.state.packedLastMinute],
        ].map(([label, value]) => (
          <div key={label} className="border-t border-rule pt-2">
            <dt className="text-muted">{label}</dt>
            <dd className="font-mono text-lead tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <fieldset>
        <legend className="text-muted">Stations</legend>
        <ul className="mt-2">
          {p.state.stations.map((s) => (
            <li key={s.spec.id}>
              <button
                type="button"
                aria-pressed={s.spec.id === p.selectedId}
                onClick={() => p.onSelect(s.spec.id)}
                className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-rule px-2 text-left hover:bg-bg aria-pressed:bg-bg aria-pressed:font-medium"
              >
                <span className="py-1.5">
                  <span className="block">{s.spec.name}</span>
                  <span className="block text-muted font-normal">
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
            </li>
          ))}
        </ul>
      </fieldset>

      <section aria-labelledby="lab-selected" className="rounded-2xl bg-bg p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="lab-selected" className="text-h3 font-medium">
            {st.spec.name}
          </h3>
          <span className="text-muted">{flowText(st)}</span>
        </div>
        {latest && (
          <dl className="mt-3">
            {SENSORS.map((s) => {
              const sensorStatus = classify(st.z[s]);
              return (
                <div
                  key={s}
                  className="flex justify-between gap-3 border-t border-rule py-1.5"
                >
                  <dt className="text-muted">{SENSOR_INFO[s].label}</dt>
                  <dd
                    className={`font-mono tabular-nums ${sensorStatus === "healthy" ? "" : STATUS_COLOR[sensorStatus]}`}
                  >
                    {latest[s].toFixed(s === "temperature" ? 1 : 2)}{" "}
                    {SENSOR_INFO[s].unit}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        <div className="mt-3 flex justify-between">
          <span id="lab-score" className="text-muted">
            How unusual
          </span>
          <span className="font-mono tabular-nums">
            {st.score.toFixed(1)}{" "}
            <span className="text-muted">(fault at {THRESHOLDS.faulty})</span>
          </span>
        </div>
        <div
          role="meter"
          aria-labelledby="lab-score"
          aria-valuemin={0}
          aria-valuemax={THRESHOLDS.faulty}
          aria-valuenow={Number(
            Math.min(st.score, THRESHOLDS.faulty).toFixed(1),
          )}
          className="mt-2 h-1.5 rounded-full bg-rule"
        >
          <div
            className={`h-full rounded-full bg-current ${STATUS_COLOR[st.status]}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-3 text-muted">{explainStation(st)}</p>
      </section>

      <div>
        <fieldset>
          <legend className="text-muted">Fault to inject</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FAULT_KINDS.map((k) => (
              <label key={k} className="cursor-pointer">
                <input
                  type="radio"
                  name="lab-fault"
                  value={k}
                  checked={p.fault === k}
                  onChange={() => p.onFault(k)}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-11 flex-col items-start justify-center rounded-2xl border border-rule px-4 py-1.5 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-bg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink hover:border-ink">
                  <span>{FAULT_LABEL[k]}</span>
                  <span className="opacity-80">{lab.faultHints[k]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={p.onInject}
            className="btn btn-primary"
          >
            Inject {FAULT_LABEL[p.fault].toLowerCase()}
            <span className="sr-only"> into the {st.spec.name}</span>
          </button>
          <button
            type="button"
            onClick={p.onRepair}
            className="btn btn-secondary"
          >
            Send repair
            <span className="sr-only"> to the {st.spec.name}</span>
          </button>
        </div>
        <p className="mt-2 min-h-5 text-muted" role="status">
          {p.feedback}
        </p>
      </div>

      <div>
        <label htmlFor="lab-speed" className="flex justify-between text-muted">
          <span>Line speed</span>
          <span className="font-mono text-ink tabular-nums">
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

      <div>
        <h3 id="lab-log" className="text-muted">
          Event log
        </h3>
        {/* role sits on a wrapper so the list keeps its list semantics */}
        <div role="log" aria-labelledby="lab-log">
          <ol className="mt-2">
            {p.state.events
              .slice(-6)
              .reverse()
              .map((e) => (
                <li
                  key={`${e.tick}-${e.kind}-${e.stationId ?? ""}-${e.message}`}
                  className="border-t border-rule py-2"
                >
                  <span className="mr-2 font-mono text-muted">
                    {clock(e.tick)}
                  </span>
                  {e.message}
                </li>
              ))}
            {p.state.events.length === 0 && (
              <li className="border-t border-rule py-2 text-muted">
                No events yet. The line is running normally.
              </li>
            )}
          </ol>
        </div>
      </div>
    </div>
  );
}
