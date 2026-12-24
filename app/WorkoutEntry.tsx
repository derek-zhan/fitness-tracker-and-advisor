import { MAX_SETS_PER_EXERCISE } from "../lib/weekly-workout";

type Props = {
  setNumber: number;
  setCount: number;
  savedSets: number[];
  reps: number;
  load: number;
  unit: "lb" | "body" | "minutes";
  repRange: string;
  bodyLabel?: string;
  lastLoad?: number;
  rest: number;
  state: "ready" | "saving" | "saved" | "pending";
  busy: boolean;
  select: (set: number) => void;
  add: () => void;
  setReps: (value: number) => void;
  setLoad: (value: number) => void;
  save: () => void;
  retry: () => void;
};

export function WorkoutEntry(props: Props) {
  const { setNumber, setCount, savedSets, reps, load, unit, repRange, bodyLabel, lastLoad, rest, state } = props;
  const editing = savedSets.includes(setNumber);
  const statuses = {
    ready: "Ready to log",
    saving: "Syncing sets to Google Sheets…",
    saved: "Sets synced to Google Sheets",
    pending: "Sets saved on this device. Sync pending.",
  };
  return <div className="entry-panel">
    <div className="set-line">
      <span>{editing ? "Editing set" : "Current set"}</span>
      <div>{Array.from({ length: setCount }, (_, index) => {
        const set = index + 1;
        const saved = savedSets.includes(set);
        return <button key={set} type="button" aria-label={`${saved ? "Edit logged" : "Select"} set ${set}`}
          aria-pressed={set === setNumber} className={`${saved ? "done" : ""} ${set === setNumber ? "active" : ""}`}
          onClick={() => props.select(set)}>{set}</button>;
      })}
      {setCount < MAX_SETS_PER_EXERCISE && <button type="button" className="add-round" onClick={props.add}
        aria-label={`Add set ${setCount + 1}`}>+</button>}</div>
    </div>
    <div className="entry-metrics">
      <Stepper label={unit === "minutes" ? "Minutes" : "Reps"} detail={`Target ${repRange}`}
        value={reps} step={1} change={props.setReps}/>
      {unit === "body" && <div className="metric-block"><span>Load</span><p>{bodyLabel || "Bodyweight"}</p></div>}
      {unit === "lb" && <Stepper label="Load" detail={lastLoad === undefined ? undefined : `Last set ${lastLoad} lb`}
        value={load} step={5} unit="lb" change={props.setLoad}/>}
    </div>
    <button type="button" className="log-set-button" onClick={props.save} disabled={props.busy}>
      <span>{editing ? "Save changes" : `Log set ${setNumber}`}</span>
      {!editing && rest > 0 && <b>Starts rest timer</b>}
    </button>
    <div className="entry-sync">
      <p className="sync-line" role="status">{statuses[state]}</p>
      {state === "pending" && <button type="button" onClick={props.retry}>Retry sync</button>}
    </div>
  </div>;
}

function Stepper({ label, detail, value, step, unit, change }: {
  label: string; detail?: string; value: number; step: number; unit?: string; change: (value: number) => void;
}) {
  return <div className="metric-block">
    <div className="metric-label">{label}{detail && <small>{detail}</small>}</div>
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => change(Math.max(0, value - step))} aria-label={`Decrease ${label.toLowerCase()}`}>−</button>
      <strong>{value}{unit && <em>{unit}</em>}</strong>
      <button type="button" onClick={() => change(value + step)} aria-label={`Increase ${label.toLowerCase()}`}>+</button>
    </div>
  </div>;
}
