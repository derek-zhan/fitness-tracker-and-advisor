"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type PendingSet = {
  sessionId: string;
  program: "weekly7";
  day: number;
  dayLabel: string;
  workoutType: string;
  exercise: string;
  exerciseOrder: string;
  exerciseIndex: number;
  setNumber: number;
  reps: number;
  load: number;
};

const queueKey = (sessionId: string) => "forge-pending-sets:" + sessionId;

export function pendingSets(sessionId: string): PendingSet[] {
  return JSON.parse(localStorage.getItem(queueKey(sessionId)) ?? "[]") as PendingSet[];
}

function persist(sessionId: string, sets: PendingSet[]) {
  if (sets.length) localStorage.setItem(queueKey(sessionId), JSON.stringify(sets));
  else localStorage.removeItem(queueKey(sessionId));
}

export function enqueueSet(set: PendingSet) {
  persist(set.sessionId, [...pendingSets(set.sessionId), set]);
}

export function useSetSync(sessionId: string, enabled: boolean, request: typeof fetch) {
  const [state, setState] = useState<"ready" | "saving" | "saved" | "pending">("ready");
  const running = useRef(new Map<string, Promise<boolean>>());

  const flush = useCallback(() => {
    if (!sessionId || !enabled) return Promise.resolve(true);
    const existing = running.current.get(sessionId);
    if (existing) return existing;
    const drain = async () => {
      try {
        let next = pendingSets(sessionId)[0];
        if (!next) return true;
        setState("saving");
        while (next) {
          if (!navigator.onLine) throw new Error("Offline");
          const response = await request("/api/workouts", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "set", ...next }),
          });
          if (!response.ok) throw new Error("Set could not sync");
          const remaining = pendingSets(sessionId).slice(1);
          persist(sessionId, remaining);
          next = remaining[0];
        }
        setState("saved");
        return true;
      } catch {
        setState("pending");
        return false;
      }
    };
    const work = Promise.resolve().then(async () => {
      if (!navigator.locks) return drain();
      return await navigator.locks.request(queueKey(sessionId), drain);
    }).catch(() => {
      setState("pending");
      return false;
    }).finally(() => running.current.delete(sessionId));
    running.current.set(sessionId, work);
    return work;
  }, [enabled, request, sessionId]);

  useEffect(() => {
    if (!sessionId || !enabled) return;
    const retry = () => { void flush(); };
    retry();
    window.addEventListener("online", retry);
    window.addEventListener("focus", retry);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("focus", retry);
    };
  }, [enabled, flush, sessionId]);

  return { state, flush };
}
