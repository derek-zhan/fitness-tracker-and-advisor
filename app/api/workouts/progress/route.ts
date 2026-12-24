import { and, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { workoutSessions, workoutSets } from "../../../../db/schema";
import { allowedConnectionForRequest } from "../../../../lib/device-auth";
import { torontoDateKey } from "../../../../lib/weight-check-in";

function torontoMidnight(day: Date) {
  const offset = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    timeZoneName: "longOffset",
  }).formatToParts(day).find(part => part.type === "timeZoneName")?.value.slice(3);
  return new Date(day.toISOString().slice(0, 10) + "T00:00:00" + offset).toISOString();
}

export async function GET(request: Request) {
  try {
    const identity = await allowedConnectionForRequest(request);
    if (identity.status !== "connected" || !identity.deviceIdHash) {
      return Response.json({ error: "Connect Google to view progress" }, { status: 401 });
    }
    const monday = new Date(torontoDateKey() + "T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const nextMonday = new Date(monday);
    nextMonday.setUTCDate(monday.getUTCDate() + 7);
    const [progress] = await getDb().select({
      workouts: sql<number>`count(distinct case when ${workoutSessions.status} = 'complete' then ${workoutSessions.id} end)`,
      sets: sql<number>`count(distinct case when ${workoutSets.id} is not null
        then json_array(${workoutSets.sessionId}, ${workoutSets.exercise}, ${workoutSets.setNumber}) end)`,
    }).from(workoutSessions)
      .leftJoin(workoutSets, eq(workoutSets.sessionId, workoutSessions.id))
      .where(and(
        eq(workoutSessions.deviceIdHash, identity.deviceIdHash),
        gte(workoutSessions.workoutDate, torontoMidnight(monday)),
        lt(workoutSessions.workoutDate, torontoMidnight(nextMonday)),
      ));
    return Response.json(progress, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Weekly totals could not be loaded" }, { status: 500 });
  }
}
