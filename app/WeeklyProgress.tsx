"use client";

import { useEffect, useState } from "react";

type Totals = { workouts: number; sets: number };
type CheckIn = { completed: boolean; weightProgress: { change: number | null } };

const exampleTotals = { workouts: 2, sets: 24 };
const exampleCheckIn = { completed: false, weightProgress: { change: -1.7 } };

async function read<T>(path: string, signal: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(path, { cache: "no-store", signal });
    return response.ok ? await response.json() as T : null;
  } catch {
    return null;
  }
}

export function WeeklyProgress({ preview, openCheckIn }: { preview: boolean; openCheckIn: () => void }) {
  const [totals, setTotals] = useState<Totals | null | undefined>();
  const [checkIn, setCheckIn] = useState<CheckIn | null | undefined>();

  useEffect(() => {
    if (preview) return;
    const request = new AbortController();
    void read<Totals>("/api/workouts/progress", request.signal).then(value => {
      if (!request.signal.aborted) setTotals(value);
    });
    void read<CheckIn>("/api/check-in", request.signal).then(value => {
      if (!request.signal.aborted) setCheckIn(value);
    });
    return () => request.abort();
  }, [preview]);

  const weekly = preview ? exampleTotals : totals;
  const reflection = preview ? exampleCheckIn : checkIn;
  const change = reflection?.weightProgress.change;
  return <section className="weekly-progress" aria-labelledby="weekly-progress-title">
    <div className="weekly-progress-heading">
      <h2 id="weekly-progress-title">This week</h2>
      <p>{preview ? "Sample data" : "Workout totals for this device"}</p>
    </div>
    <dl>
      <div><dt>Workouts finished</dt><dd>{weekly?.workouts ?? (weekly === undefined ? "…" : "Unavailable")}</dd></div>
      <div><dt>Sets logged</dt><dd>{weekly?.sets ?? (weekly === undefined ? "…" : "Unavailable")}</dd></div>
      <div><dt>Weight since last check-in</dt><dd>{change == null ? (reflection === undefined ? "…" : "—") : `${change > 0 ? "+" : ""}${change.toFixed(1)} lb`}</dd></div>
      <div><dt>Weekly check-in</dt><dd><button type="button" onClick={openCheckIn}>
        {reflection ? (reflection.completed ? "View check-in" : "Start check-in") : "Open check-in"}
      </button></dd></div>
    </dl>
  </section>;
}
