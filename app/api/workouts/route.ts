import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { workoutSessions, workoutSets } from "../../../db/schema";
import { allowedConnectionForRequest } from "../../../lib/device-auth";
import { accessTokenForDevice, createWeeklyWorkout, createWorkoutWeek, ensureWorkoutLogSheet, finishWeeklyWorkout, GoogleReauthorizationRequiredError, readPreviousWeeklyWorkoutSets, readPreviousWeekWorkoutSets, readWeeklyWorkoutCatalog, resumeWeeklyWorkout, sheetTabExists, upsertWorkoutSetLog, writeWeeklyWorkoutDate, writeWeeklyWorkoutSet, writeWorkoutSet } from "../../../lib/google";
import { isOwnerGoogleEmail, ownerWorkoutFor } from "../../../lib/owner-workouts";
import { MAX_SETS_PER_EXERCISE, readRecordedWeeklySets } from "../../../lib/weekly-workout";

type Payload = {
  action?: "start" | "set" | "finish";
  mode?: "new" | "continue";
  program?: "strength4" | "glute6" | "weekly7";
  day?: number;
  dayLabel?: string;
  workoutType?: string;
  sheetId?: string;
  date?: string;
  sessionId?: string;
  exercise?: string;
  exerciseOrder?: string;
  setNumber?: number;
  exerciseIndex?: number;
  reps?: number;
  load?: number;
  durationMinutes?: number;
  totalSets?: number;
  cardioCompleted?: boolean;
  notes?: string;
};

export async function POST(request: Request) {
  try {
    const payload = await request.json() as Payload;
    const db = getDb();
    const identity = await allowedConnectionForRequest(request);
    if (!identity.deviceIdHash) return Response.json({ error:"Connect Google Sheets before starting", code:"google_auth_required" }, { status:401 });
    if (payload.action === "start") {
      if (!payload.day || !payload.program || !payload.date) return Response.json({ error:"Missing workout details" }, { status:400 });
      const accessToken = await accessTokenForDevice(identity.deviceIdHash);
      if (!accessToken) return Response.json({ error:"Connect Google Sheets before starting", code:"google_auth_required" }, { status:401 });
      const isWeekly=payload.program==="weekly7";
      const isGlute=payload.program==="glute6";
      if(!isWeekly&&!isOwnerGoogleEmail(identity.connection?.email))return Response.json({error:"This personal program is not available for this account",code:"program_not_allowed"},{status:403});
      const continueWeekly = isWeekly&&payload.mode === "continue";
      let latestWeeklyTab="";
      let sourceSheetId:string|undefined;
      if(isWeekly){const entry=(await readWeeklyWorkoutCatalog(accessToken))[payload.day-1];if(!entry?.available||!entry.workout)return Response.json({error:entry?.error||"Workout sheet was not found"},{status:404});sourceSheetId=entry.workout.sheetId;latestWeeklyTab=entry.workout.sheetTab}
      else sourceSheetId=ownerWorkoutFor(payload.program,payload.day)?.sheetId;
      if (!sourceSheetId) return Response.json({ error:"Missing workout sheet" }, { status:400 });
      const requestedWorkoutDay = isWeekly?200+payload.day:isGlute?100+payload.day:payload.day;
      const exerciseSets:Record<number,number[]>={1:[4,4,3,4,3,3,3],2:[4,4,3,4,3],3:[4,4,4,4,4,3,3],4:[4,3,4,3,3]};
      const activeSessions = await db.select().from(workoutSessions).where(and(eq(workoutSessions.deviceIdHash,identity.deviceIdHash),eq(workoutSessions.status,"active"),eq(workoutSessions.workoutDay,requestedWorkoutDay),eq(workoutSessions.sourceSheetId,sourceSheetId))).orderBy(desc(workoutSessions.createdAt)).limit(1);
      let activeSession:typeof workoutSessions.$inferSelect|undefined=activeSessions[0];
      if (activeSession && (!activeSession.sheetTab || !await sheetTabExists(accessToken, activeSession.sourceSheetId, activeSession.sheetTab))) {
        await db.update(workoutSessions).set({ status:"abandoned", completedAt:new Date().toISOString() }).where(eq(workoutSessions.id,activeSession.id));
        activeSession = undefined;
      }
      if (continueWeekly&&(!activeSession||activeSession.sheetTab!==latestWeeklyTab)) return Response.json({error:"The latest workout does not have an unfinished session to continue"},{status:409});
      if (isWeekly&&!continueWeekly&&activeSession) {
        await db.update(workoutSessions).set({status:"abandoned",completedAt:new Date().toISOString()}).where(eq(workoutSessions.id,activeSession.id));
        activeSession=undefined;
      }
      if (activeSession) {
        const resumedDay=activeSession.workoutDay>200?activeSession.workoutDay-200:activeSession.workoutDay>100?activeSession.workoutDay-100:activeSession.workoutDay;
        const weeklySource=activeSession.workoutDay>200?await resumeWeeklyWorkout(accessToken,activeSession.sourceSheetId,activeSession.sheetTab!,resumedDay):null;
        const savedSets=weeklySource?readRecordedWeeklySets(weeklySource.workout,weeklySource.rows):await db.select({ exercise:workoutSets.exercise, setNumber:workoutSets.setNumber, reps:workoutSets.reps, load:workoutSets.load }).from(workoutSets).where(eq(workoutSets.sessionId,activeSession.id)).orderBy(workoutSets.id);
        if(weeklySource)await writeWeeklyWorkoutDate(accessToken,activeSession.sourceSheetId,activeSession.sheetTab!,new Date(activeSession.workoutDate));
        const previousSets=weeklySource?await readPreviousWeeklyWorkoutSets(accessToken,weeklySource.workout):activeSession.workoutDay<=100?await readPreviousWeekWorkoutSets(accessToken,activeSession.sourceSheetId,activeSession.sheetTab!,exerciseSets[resumedDay]||[]):[];
        return Response.json({sessionId:activeSession.id,workoutDay:activeSession.workoutDay,workoutDate:activeSession.workoutDate,sets:savedSets,previousSets,workout:weeklySource?.workout,resumed:true});
      }
      const weeklyWorkout=isWeekly?await createWeeklyWorkout(accessToken,payload.day,new Date(payload.date),sourceSheetId):null;
      const workoutWeek=!isWeekly&&!isGlute?await createWorkoutWeek(accessToken,sourceSheetId,new Date(payload.date),exerciseSets[payload.day]||[]):null;
      const sheetTab=isWeekly?weeklyWorkout!.workout.sheetTab:isGlute?await ensureWorkoutLogSheet(accessToken,sourceSheetId):workoutWeek!.sheetTab;
      const sessionId = crypto.randomUUID();
      await db.insert(workoutSessions).values({ id:sessionId, workoutDay:requestedWorkoutDay, sourceSheetId, workoutDate:payload.date, deviceIdHash:identity.deviceIdHash, sheetTab });
      return Response.json({sessionId,sheetTab,workout:weeklyWorkout?.workout,previousSets:weeklyWorkout?.previousSets||workoutWeek?.previousSets||[]},{status:201});
    }
    if (payload.action === "set") {
      if (!payload.sessionId || !payload.day || !payload.exercise || !payload.setNumber || payload.exerciseIndex === undefined) return Response.json({ error:"Missing set details" }, { status:400 });
      if (payload.setNumber > MAX_SETS_PER_EXERCISE) return Response.json({ error:`A maximum of ${MAX_SETS_PER_EXERCISE} sets can be saved per exercise` }, { status:400 });
      const [session] = await db.select().from(workoutSessions).where(eq(workoutSessions.id,payload.sessionId)).limit(1);
      if (!session || session.deviceIdHash !== identity.deviceIdHash || !session.sheetTab) return Response.json({ error:"Workout session was not found" }, { status:404 });
      if(session.workoutDay<=200&&!isOwnerGoogleEmail(identity.connection?.email))return Response.json({error:"This personal program is not available for this account"},{status:403});
      const accessToken = await accessTokenForDevice(identity.deviceIdHash);
      if (!accessToken) return Response.json({ error:"Reconnect Google Sheets", code:"google_auth_required" }, { status:401 });
      let sheetTab = session.sheetTab;
      if (!await sheetTabExists(accessToken, session.sourceSheetId, sheetTab)) {
        const resumedDay=session.workoutDay>200?session.workoutDay-200:session.workoutDay>100?session.workoutDay-100:session.workoutDay;
        const exerciseSets:Record<number,number[]>={1:[4,4,3,4,3,3,3],2:[4,4,3,4,3],3:[4,4,4,4,4,3,3],4:[4,3,4,3,3]};
        sheetTab=session.workoutDay>200?(await createWeeklyWorkout(accessToken,resumedDay,new Date(session.workoutDate),session.sourceSheetId)).workout.sheetTab:session.workoutDay>100?await ensureWorkoutLogSheet(accessToken,session.sourceSheetId):(await createWorkoutWeek(accessToken,session.sourceSheetId,new Date(session.workoutDate),exerciseSets[resumedDay]||[])).sheetTab;
        await db.update(workoutSessions).set({ sheetTab }).where(eq(workoutSessions.id,session.id));
      }
      if (session.workoutDay>200) {
        if (!payload.exerciseOrder) return Response.json({error:"Missing exercise order"},{status:400});
        const day=session.workoutDay-200;
        const source=await resumeWeeklyWorkout(accessToken,session.sourceSheetId,sheetTab,day);
        await writeWeeklyWorkoutSet(accessToken,source.workout,payload.exerciseOrder,payload.exercise,payload.setNumber,payload.reps??0,payload.load??0);
      }else if(sheetTab==="Workout Log")await upsertWorkoutSetLog(accessToken,session.sourceSheetId,[(session.workoutDate||new Date().toISOString()).slice(0,10),"Glute 6-Day",payload.dayLabel||`Day ${payload.day}`,payload.workoutType||"",payload.exercise,payload.setNumber,payload.reps??0,payload.load??0,""]);
      else await writeWorkoutSet(accessToken,session.sourceSheetId,sheetTab,payload.exerciseIndex,payload.setNumber,payload.reps??0,payload.load??0);
      const setMatch=and(eq(workoutSets.sessionId,payload.sessionId),eq(workoutSets.exercise,payload.exercise),eq(workoutSets.setNumber,payload.setNumber));
      const [existingSet]=await db.select({id:workoutSets.id}).from(workoutSets).where(setMatch).limit(1);
      if (existingSet) await db.update(workoutSets).set({reps:payload.reps??0,load:payload.load??0}).where(setMatch);
      else await db.insert(workoutSets).values({ sessionId:payload.sessionId, workoutDay:session.workoutDay, exercise:payload.exercise, setNumber:payload.setNumber, reps:payload.reps ?? 0, load:payload.load ?? 0 });
      return Response.json({ saved:true });
    }
    if (payload.action === "finish") {
      if (!payload.sessionId) return Response.json({ error:"Missing session" }, { status:400 });
      const [session]=await db.select().from(workoutSessions).where(eq(workoutSessions.id,payload.sessionId)).limit(1);
      if (!session || session.deviceIdHash!==identity.deviceIdHash) return Response.json({error:"Workout session was not found"},{status:404});
      if(session.workoutDay<=200&&!isOwnerGoogleEmail(identity.connection?.email))return Response.json({error:"This personal program is not available for this account"},{status:403});
      if (session.workoutDay>200&&session.sheetTab) {
        const accessToken=await accessTokenForDevice(identity.deviceIdHash);
        if (!accessToken) return Response.json({error:"Reconnect Google Sheets",code:"google_auth_required"},{status:401});
        const source=await resumeWeeklyWorkout(accessToken,session.sourceSheetId,session.sheetTab,session.workoutDay-200);
        await finishWeeklyWorkout(accessToken,source.workout,Boolean(payload.cardioCompleted),payload.notes||"");
      }
      await db.update(workoutSessions).set({ status:"complete", durationMinutes:payload.durationMinutes ?? 0, totalSets:payload.totalSets ?? 0, completedAt:new Date().toISOString() }).where(eq(workoutSessions.id,payload.sessionId));
      return Response.json({ complete:true });
    }
    return Response.json({ error:"Unknown action" }, { status:400 });
  } catch (error) {
    if (error instanceof GoogleReauthorizationRequiredError) return Response.json({ error:"Reconnect Google Sheets", code:"google_reauthorize_required" }, { status:401 });
    const message = error instanceof Error ? error.message : "Unable to save workout";
    return Response.json({ error:message }, { status:500 });
  }
}
