/* eslint-disable jsx-a11y/no-interactive-element-to-noninteractive-role */
"use client";

import { AccessManager } from "./AccessManager";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { foundWeeklyDays, MAX_SETS_PER_EXERCISE, WEEKDAYS, youtubeEmbedUrl, type WeeklyCatalogDay, type WeeklyWorkout } from "../lib/weekly-workout";

type ProgramId = "weekly7";
type Exercise = { order:string; name:string; sets:number; reps:number; repRange:string; load:number; unit:"lb"|"body"|"minutes"; rest:number; cue:string; bodyLabel?:string; videoUrl?:string };
type Workout = { program:ProgramId; day:number; dayName?:string; type:string; focus:string; accent:string; sheetId:string; sheetUrl:string; sheetTab?:string; lastDate:string; previousDate?:string; nextWeek?:string; exercises:Exercise[]; warmupVideoUrl?:string; cardio?:string };
type SetLog = { exercise:string; set:number; reps:number; load:number; baselineLoad:number };
type PreviousSet = { exerciseIndex:number; setNumber:number; reps:number; load:number };
type StartWorkoutResponse = { sessionId?:string; workoutDay?:number; workoutDate?:string; workout?:WeeklyWorkout; sets?:Array<{exercise:string; setNumber:number; reps:number; load:number}>; previousSets?:PreviousSet[]; resumed?:boolean; error?:string };
type WorkoutStage = "warmup" | "exercise" | "finish";
type WorkoutDraft = { sessionId:string; programId:ProgramId; selectedDay:number; exerciseIndex:number; setNumber:number; reps:number; load:number; logs:SetLog[]; previousSets:PreviousSet[]; startedAt:number; stage:WorkoutStage; cardioCompleted:boolean; notes:string };
type View = "owner" | "home" | "checkin" | "import" | "workout" | "summary";
type SectionView = Exclude<View, "workout" | "summary">;
type AuthState = "not_allowed" | "checking" | "disconnected" | "connected" | "reauthorization_required";
type WeightCheckInState = "hidden" | "loading" | "ready" | "saving";
type CheckInQuestion = { column:number; label:string };
type CheckInAnswer = CheckInQuestion & { value:string };
type WeightPoint = { date:string; weight:number };
type CheckInData = { date:string; previousDate:string|null; weekNumber:number; completed:boolean; questions:CheckInQuestion[]; answers:CheckInAnswer[]; weightProgress:{fromDate:string|null;toDate:string;points:WeightPoint[];startWeight:number|null;endWeight:number|null;change:number|null};sheetUrl:string };
type CheckInStage = "landing" | "questions" | "finish";
type CheckInDraft = { date:string; step:number; answers:CheckInAnswer[] };
type ImportResult = { folderId?:string; title:string; folderUrl:string; warnings:string[]; createdSheets?:string[]; notesSheet?:string; existing?:boolean; partial?:boolean };

const workoutDraftKey="forge-active-workout";


const localWeeklyPreview:WeeklyCatalogDay[]=[{
  day:1, dayName:"Monday", available:true, continueWeek:"Week 2",
  workout:{
    program:"weekly7",day:1,dayName:"Monday",type:"Upper Body",focus:"Dumbbell Press · Cable Row · Lateral Raise",accent:"SHEET PROGRAM",
    sheetId:"local-preview",sheetUrl:"#",sheetTab:"Week 2",lastDate:"Week 2",previousDate:"Sep 5, 2026",nextWeek:"Week 3",
    exercises:[{order:"A1",name:"Dumbbell Chest Press",sets:4,reps:10,repRange:"8–10",load:50,unit:"lb",rest:90,cue:"Control every rep.",sheetRow:5},{order:"A2",name:"Cable Row",sets:3,reps:10,repRange:"8–12",load:40,unit:"lb",rest:90,cue:"Keep your shoulders steady.",sheetRow:6},{order:"A3",name:"Lateral Raise",sets:3,reps:12,repRange:"10–12",load:15,unit:"lb",rest:60,cue:"Move with control.",sheetRow:7}],
    cardio:"10 min incline walk",cardioStatusCell:"H17",notesCell:"B19",repsColumn:"F",loadColumn:"G",commentsColumn:"H",
  },
}];

// Sample four training days make responsive list previews representative.
const previewSeed=localWeeklyPreview[0].workout!;
for(const day of [3,5,7]){
  const dayName=WEEKDAYS[day-1];
  localWeeklyPreview.push({day,dayName,available:true,workout:{...previewSeed,day,dayName,sheetId:`local-preview-${day}`,nextWeek:`Week ${day===7?4:2}`}});
}
const localCheckInPreview:CheckInData={
  date:"2026-09-13",previousDate:"2026-09-06",weekNumber:2,completed:false,
  questions:[
    {column:2,label:"Question 1: What is something you want to improve on this week?"},
    {column:3,label:"Question 2: What is your goal this week? What are you going to do to ensure you hit it?"},
  ],
  answers:[],sheetUrl:"#",
  weightProgress:{fromDate:"2026-09-06",toDate:"2026-09-13",points:[{date:"2026-09-06",weight:157.2},{date:"2026-09-09",weight:156.3},{date:"2026-09-13",weight:155.5}],startWeight:157.2,endWeight:155.5,change:-1.7},
};

function weekLabel(){const now=new Date();const monday=new Date(now);monday.setDate(now.getDate()-((now.getDay()+6)%7));const sunday=new Date(monday);sunday.setDate(monday.getDate()+6);return `${monday.toLocaleDateString("en-CA",{month:"short",day:"numeric"})} – ${sunday.toLocaleDateString("en-CA",{month:"short",day:"numeric"})}`}
function currentWorkoutDay(now=new Date()){return now.getDay()||7}
function workoutDayLabel(workout:Workout){return workout.dayName||`Day ${workout.day}`}
function formatTime(seconds:number){return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`}
function uniqueSetLogs(items:SetLog[]){const unique=new Map<string,SetLog>();for(const item of items)unique.set(`${item.exercise}:${item.set}`,item);return [...unique.values()]}
function hasEverySet(logs:SetLog[],exercise:Exercise){return Array.from({length:exercise.sets},(_,index)=>index+1).every(set=>logs.some(item=>item.exercise===exercise.name&&item.set===set))}
function readWorkoutDraft(){try{return JSON.parse(localStorage.getItem(workoutDraftKey)||"null") as WorkoutDraft|null}catch{return null}}
function readCheckInDraft(checkInDraftKey:string){try{return JSON.parse(localStorage.getItem(checkInDraftKey)||"null") as CheckInDraft|null}catch{return null}}
function currentTime(){return Date.now()}
function displayDate(value:string|null){if(!value)return "First check-in";const [year,month,day]=value.split("-").map(Number);return new Date(year,month-1,day).toLocaleDateString("en-CA",{month:"short",day:"numeric",year:"numeric"})}
function WeightTrend({points}:{points:WeightPoint[]}){if(points.length<2)return null;const min=Math.min(...points.map(point=>point.weight));const max=Math.max(...points.map(point=>point.weight));const spread=Math.max(1,max-min);const plotted=points.map((point,index)=>`${points.length===1?50:index/(points.length-1)*100},${86-(point.weight-min)/spread*72}`).join(" ");return <div className="weight-chart" role="img" aria-label={`Weight trend from ${points[0].weight} to ${points.at(-1)!.weight} pounds`}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="86" x2="100" y2="86"/><line x1="0" y1="14" x2="100" y2="14"/><polyline points={plotted}/>{points.map((point,index)=>{const [x,y]=plotted.split(" ")[index].split(",");return <circle key={`${point.date}-${index}`} cx={x} cy={y} r="2.2"/>})}</svg><div><span>{displayDate(points[0].date)}</span><span>{displayDate(points.at(-1)!.date)}</span></div></div>}

export default function Home(){
  const [view,setView]=useState<View>("import");
  const programId:ProgramId="weekly7";
  const [selectedDay,setSelectedDay]=useState(1);
  const [exerciseIndex,setExerciseIndex]=useState(0);
  const [setNumber,setSetNumber]=useState(1);
  const [reps,setReps]=useState(10);
  const [load,setLoad]=useState(0);
  const [logs,setLogs]=useState<SetLog[]>([]);
  const [previousSets,setPreviousSets]=useState<PreviousSet[]>([]);
  const [restLeft,setRestLeft]=useState(0);
  const [restComplete,setRestComplete]=useState(false);
  const [resting,setResting]=useState(false);
  const [syncState,setSyncState]=useState<"idle"|"saving"|"saved">("idle");
  const [sessionId,setSessionId]=useState("");
  const [startedAt,setStartedAt]=useState(0);
  const [duration,setDuration]=useState(0);
  const [googleEmail,setGoogleEmail]=useState("");
  const checkInDraftKey="forge-active-check-in:"+googleEmail;
  const [hasForgeFolder,setHasForgeFolder]=useState(false);
  const [owner,setOwner]=useState(false);
  const [authState,setAuthState]=useState<AuthState>("checking");
  const [notice,setNotice]=useState("");
  const [weeklyDays,setWeeklyDays]=useState<WeeklyCatalogDay[]>(()=>WEEKDAYS.map((dayName,index)=>({day:index+1,dayName,available:false,error:"Connect Google to load"})));
  const [weeklyState,setWeeklyState]=useState<"idle"|"loading"|"ready"|"connect"|"error">("idle");
  const [stage,setStage]=useState<WorkoutStage>("exercise");
  const [cardioCompleted,setCardioCompleted]=useState(false);
  const [notes,setNotes]=useState("");
  const [weightCheckInState,setWeightCheckInState]=useState<WeightCheckInState>("hidden");
  const [weightDialogOpen,setWeightDialogOpen]=useState(false);
  const [weightValue,setWeightValue]=useState("");
  const [weightError,setWeightError]=useState("");
  const [previewMode,setPreviewMode]=useState(false);
  const [currentDay,setCurrentDay]=useState<number|null>(null);
  const [checkInState,setCheckInState]=useState<"idle"|"loading"|"ready"|"saving"|"error">("idle");
  const [checkInData,setCheckInData]=useState<CheckInData|null>(null);
  const [checkInStage,setCheckInStage]=useState<CheckInStage>("landing");
  const [checkInStep,setCheckInStep]=useState(0);
  const [checkInAnswers,setCheckInAnswers]=useState<CheckInAnswer[]>([]);
  const [checkInError,setCheckInError]=useState("");
  const [importState,setImportState]=useState<"idle"|"saving"|"done"|"error">("idle");
  const [importFile,setImportFile]=useState<File|null>(null);
  const [importResult,setImportResult]=useState<ImportResult|null>(null);
  const [importError,setImportError]=useState("");
  const timer=useRef<ReturnType<typeof setInterval>|null>(null);
  const restEndsAt=useRef(0);
  const weightTrigger=useRef<HTMLButtonElement|null>(null);
  const weightInput=useRef<HTMLInputElement|null>(null);
  const weightDialog=useRef<HTMLDivElement|null>(null);
  const weightSaving=useRef(false);
  const checkInInput=useRef<HTMLTextAreaElement|null>(null);
  const visibleWeeklyDays=useMemo(()=>foundWeeklyDays(weeklyDays),[weeklyDays]);
  const workouts=useMemo(()=>visibleWeeklyDays.flatMap(item=>item.workout?[item.workout as Workout]:[]),[visibleWeeklyDays]);
  const selectedWeeklyDay=visibleWeeklyDays.find(item=>item.day===selectedDay);
  const workout=workouts.find(item=>item.day===selectedDay)||workouts[0];
  const exercise=workout?.exercises[exerciseIndex];
  const totalSets=workout?.exercises.reduce((sum,item)=>sum+item.sets,0)||0;
  const plannedSetsLogged=workout?logs.filter(item=>{const planned=workout.exercises.find(candidate=>candidate.name===item.exercise);return planned&&item.set<=planned.sets}).length:0;
  const progress=totalSets?Math.min(100,Math.round(plannedSetsLogged/totalSets*100)):0;
  const currentBaseline=previousSets.find(item=>item.exerciseIndex===exerciseIndex&&item.setNumber===setNumber);
  const lastLoggedSet=exercise?[...logs].filter(item=>item.exercise===exercise.name&&item.set<setNumber).sort((a,b)=>b.set-a.set)[0]:undefined;
  const currentSetLogged=exercise?logs.some(item=>item.exercise===exercise.name&&item.set===setNumber):false;
  const visibleSetCount=exercise?Math.min(MAX_SETS_PER_EXERCISE,Math.max(exercise.sets,setNumber,...logs.filter(item=>item.exercise===exercise.name).map(item=>item.set))):0;

  useEffect(()=>{if(!resting)return;const updateRest=()=>{const remaining=Math.max(0,Math.ceil((restEndsAt.current-Date.now())/1000));setRestLeft(remaining);if(remaining===0){setResting(false);setRestComplete(true)}};updateRest();timer.current=setInterval(updateRest,1000);document.addEventListener("visibilitychange",updateRest);window.addEventListener("focus",updateRest);window.addEventListener("pageshow",updateRest);return()=>{if(timer.current)clearInterval(timer.current);timer.current=null;document.removeEventListener("visibilitychange",updateRest);window.removeEventListener("focus",updateRest);window.removeEventListener("pageshow",updateRest)}},[resting]);
  useEffect(()=>{if(!restComplete)return;const timeout=window.setTimeout(()=>setRestComplete(false),4000);return()=>window.clearTimeout(timeout)},[restComplete]);
  useEffect(()=>{const refreshCurrentDay=()=>setCurrentDay(currentWorkoutDay());refreshCurrentDay();window.addEventListener("focus",refreshCurrentDay);window.addEventListener("pageshow",refreshCurrentDay);return()=>{window.removeEventListener("focus",refreshCurrentDay);window.removeEventListener("pageshow",refreshCurrentDay)}},[]);
  useEffect(()=>{if(view!=="workout"||!sessionId)return;localStorage.setItem(workoutDraftKey,JSON.stringify({sessionId,programId,selectedDay,exerciseIndex,setNumber,reps,load,logs,previousSets,startedAt,stage,cardioCompleted,notes} satisfies WorkoutDraft))},[view,sessionId,programId,selectedDay,exerciseIndex,setNumber,reps,load,logs,previousSets,startedAt,stage,cardioCompleted,notes]);

  const protectedFetch=useCallback(async (path: string, options?: RequestInit) => {
    const response = await fetch(path, options);
    if (response.status === 401 || response.status === 403) {
      setAuthState("reauthorization_required");
      setNotice("Sign in with an approved Google account to continue.");
      setOwner(false);
      setResting(false);
    }
    return response;
  },[]);

  async function refreshConnection(loadAfter=false){
    try{
      const response=await fetch("/api/google/status",{cache:"no-store"});
      const data=await response.json() as {status?:AuthState;connected?:boolean;email?:string;hasForgeFolder?:boolean;personalPrograms?:boolean};
      const next=response.ok&&data.connected&&data.email?"connected":data.status==="not_allowed"?"not_allowed":data.status==="reauthorization_required"?"reauthorization_required":"disconnected";setAuthState(next);
      if(next==="connected"){
        const foundForgeFolder=Boolean(data.hasForgeFolder);setHasForgeFolder(foundForgeFolder);setView(foundForgeFolder?"home":"import");
        setOwner(data.personalPrograms===true);setGoogleEmail(data.email!);
        if(foundForgeFolder&&(loadAfter||weeklyState!=="ready"))await loadWeeklyCatalog();else if(!foundForgeFolder)setWeeklyState("ready")
      }
      else{setGoogleEmail("");setHasForgeFolder(false);setView("import");setWeightCheckInState("hidden");setWeeklyState("connect");if(next==="reauthorization_required")setNotice("Reconnect Google to continue.")}
    }catch{setAuthState("disconnected");setHasForgeFolder(false);setView("import");setWeightCheckInState("hidden");setWeeklyState("connect")}
  }

  const refreshWeightCheckIn=useCallback(async ()=>{
    setWeightCheckInState("loading");
    try{
      const response=await protectedFetch("/api/weight-check-in",{cache:"no-store"});
      const data=await response.json() as {needsCheckIn?:boolean;error?:string;code?:string};
      if(!response.ok){setWeightCheckInState("hidden");if(data.code!=="google_auth_required"&&data.code!=="google_reauthorize_required")setNotice(data.error||"Weight check-in could not be loaded");return}
      setWeightCheckInState(data.needsCheckIn?"ready":"hidden");
    }catch{setWeightCheckInState("hidden");setNotice("Weight check-in could not be loaded")}
  },[protectedFetch]);

  async function loadWeeklyCatalog(){setWeeklyState("loading");try{const response=await protectedFetch("/api/workouts/weekly",{cache:"no-store"});const data=await response.json() as {days?:WeeklyCatalogDay[];error?:string;code?:string};if(!response.ok){if(data.code==="google_auth_required"||data.code==="google_reauthorize_required"){setWeeklyState("connect");return}throw new Error(data.error||"Weekday workouts could not be loaded")}const days=data.days||[];const found=foundWeeklyDays(days);setWeeklyDays(days);setSelectedDay(current=>found.some(item=>item.day===current)?current:found[0]?.day||1);if(!found.length)setNotice("No Workout Monday through Workout Sunday sheets were found in this Google Drive.");setWeeklyState("ready")}catch(error){setWeeklyState("error");setNotice(error instanceof Error?error.message:"Weekday workouts could not be loaded")}}
  async function loadCheckIn(){
    setCheckInState("loading");setCheckInError("");
    try{
      const data=previewMode?localCheckInPreview:await (async()=>{const response=await protectedFetch("/api/check-in",{cache:"no-store"});const result=await response.json() as CheckInData&{error?:string};if(!response.ok)throw new Error(result.error||"Check-in could not be loaded");return result})();
      setCheckInData(data);
      setCheckInAnswers(data.answers.length?data.answers:data.questions.map(question=>({...question,value:""})));
      setCheckInStep(0);
      setCheckInStage(data.completed?"finish":"landing");
      setCheckInState("ready");
    }catch(error){setCheckInState("error");setCheckInError(error instanceof Error?error.message:"Check-in could not be loaded")}
  }
  function selectSection(next:SectionView){
    window.scrollTo(0,0);
    if(next==="checkin")openCheckIn();else setView(next);
  }
  function openCheckIn(){setView("checkin");if(authState==="connected"&&(checkInState==="idle"||checkInState==="error"))void loadCheckIn()}
  function startCheckIn(){
    if(!checkInData||!checkInData.questions.length)return;
    const draft=readCheckInDraft(checkInDraftKey);
    if(draft?.date===checkInData.date&&draft.answers.length===checkInData.questions.length&&draft.answers.every((answer,index)=>answer.column===checkInData.questions[index].column&&answer.label===checkInData.questions[index].label)){
      setCheckInAnswers(draft.answers);setCheckInStep(Math.min(draft.step,checkInData.questions.length-1));
    }else setCheckInAnswers(checkInData.questions.map(question=>({...question,value:""})));
    setCheckInError("");setCheckInStage("questions");
  }
  function updateCheckInAnswer(value:string){setCheckInAnswers(items=>items.map((item,index)=>index===checkInStep?{...item,value}:item));setCheckInError("")}
  async function finishCheckIn(){
    if(!checkInData||checkInState==="saving")return;
    setCheckInState("saving");setCheckInError("");
    if(previewMode){localStorage.removeItem(checkInDraftKey);setCheckInData({...localCheckInPreview,completed:true,answers:checkInAnswers});setCheckInStage("finish");setCheckInState("ready");return}
    try{
      const response=await protectedFetch("/api/check-in",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({answers:checkInAnswers})});
      const data=await response.json() as CheckInData&{error?:string;code?:string};
      if(!response.ok){if(response.status===409&&data.code==="check_in_already_completed"){await loadCheckIn();return}throw new Error(data.error||"Check-in was not saved")}
      localStorage.removeItem(checkInDraftKey);setCheckInData(data);setCheckInAnswers(data.answers);setCheckInStage("finish");setCheckInState("ready");
    }catch(error){setCheckInState("ready");setCheckInError(error instanceof Error?error.message:"Check-in was not saved")}
  }
  function advanceCheckIn(){const answer=checkInAnswers[checkInStep]?.value.trim();if(!answer){setCheckInError("Add an answer before continuing.");return}if(checkInStep>=checkInAnswers.length-1){void finishCheckIn();return}setCheckInStep(step=>step+1);setCheckInError("")}
  // OAuth return and device status are intentionally handled once on mount.
  useEffect(()=>{const timeout=window.setTimeout(()=>{const params=new URLSearchParams(window.location.search);if(process.env.NODE_ENV==="development"&&["weekly7","import"].includes(params.get("preview")||"")){setPreviewMode(true);setWeeklyDays(localWeeklyPreview);setWeeklyState("ready");setWeightCheckInState("ready");setAuthState("connected");setGoogleEmail("preview@forge.local");setOwner(params.get("owner")==="1");setHasForgeFolder(params.get("preview")==="weekly7");setView(params.get("preview")==="weekly7"?"home":"import");return}const result=params.get("google");if(result){window.history.replaceState({},"","/");if(result==="not_allowed")setNotice("This Google account isn’t on the guest list. Ask the owner for access or choose another account.");
    else if(result==="mismatch")setNotice("Choose the same Google account for both steps.");
    else if(result==="permissions")setNotice("Allow all requested Drive and Sheets permissions to continue.");
    else if(result!=="connected")setNotice("Google connection was not completed. Please try again.")}void refreshConnection(result==="connected")},0);return()=>window.clearTimeout(timeout)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  // Refresh the daily shortcut whenever the connected home screen becomes active again.
  useEffect(()=>{if(authState!=="connected"||view!=="home"||previewMode)return;const refresh=()=>{void refreshWeightCheckIn()};refresh();window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);return()=>{window.removeEventListener("focus",refresh);window.removeEventListener("pageshow",refresh)}},[authState,view,previewMode,refreshWeightCheckIn]);
  useEffect(()=>{if(checkInStage!=="questions"||!checkInData)return;localStorage.setItem(checkInDraftKey,JSON.stringify({date:checkInData.date,step:checkInStep,answers:checkInAnswers} satisfies CheckInDraft))},[checkInStage,checkInData,checkInStep,checkInAnswers,checkInDraftKey]);
  useEffect(()=>{if(checkInStage!=="questions")return;const focusTimer=window.setTimeout(()=>checkInInput.current?.focus(),0);return()=>window.clearTimeout(focusTimer)},[checkInStage,checkInStep]);
  useEffect(()=>{if(!weightDialogOpen)return;const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;const focusTimer=window.setTimeout(()=>weightInput.current?.focus(),0);const onKeyDown=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();if(!weightSaving.current)setWeightDialogOpen(false);return}if(event.key!=="Tab"||!weightDialog.current)return;const controls=[...weightDialog.current.querySelectorAll<HTMLElement>('input,button:not([disabled])')];if(!controls.length)return;const first=controls[0];const last=controls[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}};document.addEventListener("keydown",onKeyDown);return()=>{window.clearTimeout(focusTimer);document.removeEventListener("keydown",onKeyDown);previouslyFocused?.focus()}},[weightDialogOpen]);
  async function submitPdfImport(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setImportError("");setImportResult(null);
    if(!importFile){setImportError("Choose a PDF to convert.");return}
    setImportState("saving");
    if(previewMode){window.setTimeout(()=>{setHasForgeFolder(true);setImportResult({title:"GluteMaxGuy",folderUrl:"#",warnings:["Sunday was saved as a rest day in Plan Notes.","Review exercises with missing starting loads in Google Drive."],createdSheets:["Workout Monday","Workout Tuesday","Workout Wednesday","Workout Thursday","Workout Friday","Workout Saturday"],notesSheet:"Plan Notes"});setImportState("done")},700);return}
    try{
      const form=new FormData();form.append("pdf",importFile);
      const response=await protectedFetch("/api/workouts/import",{method:"POST",body:form});
      const data=await response.json() as ImportResult&{error?:string};
      if(!response.ok&&response.status!==207)throw new Error(data.error||"Workout PDF could not be converted");
      setHasForgeFolder(true);setImportResult(data);setImportState("done");void loadWeeklyCatalog();
    }catch(error){setImportState("error");setImportError(error instanceof Error?error.message:"Workout PDF could not be converted")}
  }
  async function disconnect(){await fetch("/api/google/disconnect",{method:"POST"});localStorage.removeItem(workoutDraftKey);localStorage.removeItem(checkInDraftKey);setOwner(false);setImportFile(null);setImportResult(null);setGoogleEmail("");setHasForgeFolder(false);setWeightDialogOpen(false);setWeightCheckInState("hidden");setCheckInData(null);setCheckInState("idle");setWeeklyDays(WEEKDAYS.map((dayName,index)=>({day:index+1,dayName,available:false,error:"Connect Google to load"})));setWeeklyState("connect");setAuthState("disconnected");setView("import");setNotice("Google disconnected from this device.")}
  function openWeightCheckIn(){setWeightValue("");setWeightError("");setWeightDialogOpen(true)}
  function closeWeightCheckIn(){if(!weightSaving.current)setWeightDialogOpen(false)}
  async function submitWeightCheckIn(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const weight=Number(weightValue);
    if(!weightValue.trim()||!Number.isFinite(weight)||weight<=0){setWeightError("Enter a weight greater than zero.");weightInput.current?.focus();return}
    setWeightError("");weightSaving.current=true;setWeightCheckInState("saving");
    if(previewMode){weightSaving.current=false;setWeightCheckInState("hidden");setWeightDialogOpen(false);setNotice(`Weight check-in saved: ${weight} lb.`);return}
    try{
      const response=await protectedFetch("/api/weight-check-in",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({weight})});
      const data=await response.json() as {error?:string;code?:string};
      if(!response.ok){if(response.status===409&&data.code==="weight_already_checked_in"){setWeightCheckInState("hidden");setWeightDialogOpen(false);setNotice("Today's weight is already saved.");return}throw new Error(data.error||"Weight was not saved")}
      setWeightCheckInState("hidden");setWeightDialogOpen(false);setNotice(`Weight check-in saved: ${weight} lb.`);
    }catch(error){setWeightCheckInState("ready");setWeightError(error instanceof Error?error.message:"Weight was not saved")}
    finally{weightSaving.current=false}
  }
  function startRest(seconds:number){restEndsAt.current=currentTime()+seconds*1000;setRestComplete(false);setRestLeft(seconds);setResting(true)}
  function shortenRest(seconds:number){const now=currentTime();restEndsAt.current=Math.min(restEndsAt.current,now+seconds*1000);setRestLeft(Math.max(0,Math.ceil((restEndsAt.current-now)/1000)))}
  function goToFinish(){setResting(false);setRestComplete(false);setStage("finish")}
  async function startWorkoutForDay(day:number,mode:"new"|"continue"="new"){
    const chosen=workouts.find(item=>item.day===day);if(!chosen){setNotice("This weekday sheet is not available yet.");return}
    setSelectedDay(day);setNotice("");setSyncState("saving");
    if(previewMode){setSessionId("local-preview-session");setExerciseIndex(0);setSetNumber(1);setLogs([]);setPreviousSets([]);setReps(chosen.exercises[0].reps);setLoad(chosen.exercises[0].load);setStartedAt(currentTime());setStage("warmup");setCardioCompleted(false);setNotes("");setView("workout");setSyncState("saved");return}
    try{
      const response=await protectedFetch("/api/workouts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"start",mode,program:programId,day:chosen.day,dayLabel:chosen.dayName||`Day ${chosen.day}`,workoutType:chosen.type,date:new Date().toISOString()})});
      const data=await response.json() as StartWorkoutResponse;if(!response.ok||!data.sessionId)throw new Error(data.error||"Could not start workout");
      const resumedProgram:ProgramId="weekly7";const resumedDay=data.workoutDay&&data.workoutDay>200?data.workoutDay-200:day;const activeWorkout=(data.workout as Workout|undefined)||workouts.find(item=>item.day===resumedDay)||chosen;
      if(data.workout)setWeeklyDays(items=>items.map(item=>item.day===data.workout!.day?{...item,available:true,continueWeek:data.workout!.sheetTab,workout:data.workout}:item));
      const baselineSets=data.previousSets||[];const serverLogs:SetLog[]=uniqueSetLogs((data.sets||[]).map(item=>{const index=activeWorkout.exercises.findIndex(candidate=>candidate.name===item.exercise);const baseline=baselineSets.find(candidate=>candidate.exerciseIndex===index&&candidate.setNumber===item.setNumber);return {exercise:item.exercise,set:item.setNumber,reps:item.reps,load:item.load,baselineLoad:baseline?.load??0}}));
      const draft=readWorkoutDraft();const matchingDraft=draft?.sessionId===data.sessionId&&draft.programId===resumedProgram&&draft.selectedDay===resumedDay?draft:null;const restoredLogs=matchingDraft?uniqueSetLogs([...matchingDraft.logs,...serverLogs]):serverLogs;
      let nextExerciseIndex=0;let nextSetNumber=1;findNextSet:for(let index=0;index<activeWorkout.exercises.length;index++){for(let set=1;set<=activeWorkout.exercises[index].sets;set++){if(!restoredLogs.some(item=>item.exercise===activeWorkout.exercises[index].name&&item.set===set)){nextExerciseIndex=index;nextSetNumber=set;break findNextSet}}nextExerciseIndex=index;nextSetNumber=activeWorkout.exercises[index].sets}
      if(matchingDraft&&activeWorkout.exercises[matchingDraft.exerciseIndex]&&matchingDraft.setNumber>=1&&matchingDraft.setNumber<=MAX_SETS_PER_EXERCISE){nextExerciseIndex=matchingDraft.exerciseIndex;nextSetNumber=matchingDraft.setNumber}
      const nextExercise=activeWorkout.exercises[nextExerciseIndex];const selectedSaved=restoredLogs.find(item=>item.exercise===nextExercise.name&&item.set===nextSetNumber);const lastExerciseSet=[...restoredLogs].reverse().find(item=>item.exercise===nextExercise.name);const selectedBaseline=baselineSets.find(item=>item.exerciseIndex===nextExerciseIndex&&item.setNumber===nextSetNumber);
      setSelectedDay(resumedDay);setSessionId(data.sessionId);setExerciseIndex(nextExerciseIndex);setSetNumber(nextSetNumber);setLogs(restoredLogs);setPreviousSets(baselineSets);setReps(selectedSaved?.reps??matchingDraft?.reps??lastExerciseSet?.reps??selectedBaseline?.reps??nextExercise.reps);setLoad(selectedSaved?.load??matchingDraft?.load??lastExerciseSet?.load??selectedBaseline?.load??nextExercise.load);setStartedAt(matchingDraft?.startedAt??(data.workoutDate?Date.parse(data.workoutDate):currentTime()));setStage(matchingDraft?.stage??(restoredLogs.length?"exercise":"warmup"));setCardioCompleted(matchingDraft?.cardioCompleted??false);setNotes(matchingDraft?.notes??"");setView("workout");setSyncState("saved");
    }catch(error){setSyncState("idle");setNotice(error instanceof Error?error.message:"Could not connect to Google Sheets")}
  }
  function selectSet(targetSet:number,index=exerciseIndex,sessionLogs:SetLog[]=logs){if(!workout)return;const next=workout.exercises[index];const saved=sessionLogs.filter(item=>item.exercise===next.name);const exact=saved.find(item=>item.set===targetSet);const latest=[...saved].filter(item=>item.set<targetSet).sort((a,b)=>b.set-a.set)[0];const baseline=previousSets.find(item=>item.exerciseIndex===index&&item.setNumber===targetSet);setExerciseIndex(index);setSetNumber(targetSet);setReps(exact?.reps??latest?.reps??baseline?.reps??next.reps);setLoad(exact?.load??latest?.load??baseline?.load??next.load);setSyncState("saved")}
  function addRound(){if(!exercise||visibleSetCount>=MAX_SETS_PER_EXERCISE)return;selectSet(visibleSetCount+1)}
  function goToExercise(index:number,sessionLogs:SetLog[]=logs){if(!workout)return;const next=workout.exercises[index];let targetSet=1;while(targetSet<=next.sets&&sessionLogs.some(item=>item.exercise===next.name&&item.set===targetSet))targetSet++;if(targetSet>next.sets)targetSet=next.sets;selectSet(targetSet,index,sessionLogs)}
  async function saveSet(){if(syncState==="saving"||!workout||!exercise)return;const wasLogged=currentSetLogged;const entry:SetLog={exercise:exercise.name,set:setNumber,reps,load,baselineLoad:currentBaseline?.load??0};setSyncState("saving");try{const response=await protectedFetch("/api/workouts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"set",sessionId,program:programId,day:workout.day,dayLabel:workout.dayName||`Day ${workout.day}`,workoutType:workout.type,exercise:exercise.name,exerciseOrder:exercise.order,exerciseIndex,setNumber,reps,load})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"Set was not saved");setSyncState("saved")}catch(error){setSyncState("idle");setNotice(error instanceof Error?error.message:"Set was not saved");return}const updatedLogs=uniqueSetLogs([...logs,entry]);setLogs(updatedLogs);if(wasLogged)return;if(exercise.rest>0)startRest(exercise.rest);for(let offset=0;offset<workout.exercises.length;offset++){const nextIndex=(exerciseIndex+offset)%workout.exercises.length;const next=workout.exercises[nextIndex];if(!hasEverySet(updatedLogs,next)){goToExercise(nextIndex,updatedLogs);return}}}
  async function finishWorkout(){if(syncState==="saving")return;const durationMinutes=Math.max(1,Math.round((currentTime()-startedAt)/60000));setResting(false);setSyncState("saving");if(previewMode){localStorage.removeItem(workoutDraftKey);setDuration(durationMinutes);setSyncState("saved");setView("summary");return}try{const response=await protectedFetch("/api/workouts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"finish",sessionId,durationMinutes,totalSets:logs.length,cardioCompleted,notes})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"Workout completion was not saved");localStorage.removeItem(workoutDraftKey);if(programId==="weekly7")setWeeklyDays(items=>items.map(item=>item.day===selectedDay?{...item,continueWeek:undefined}:item));setDuration(durationMinutes);setSyncState("saved");setView("summary")}catch(error){setSyncState("idle");setNotice(error instanceof Error?error.message:"Your sets are saved, but the workout could not be finished.")}}

  const currentVolume=logs.reduce((sum,item)=>sum+item.load*item.reps,0);const baselineVolume=logs.reduce((sum,item)=>sum+item.baselineLoad*item.reps,0);const volumeChange=baselineVolume?Math.round((currentVolume-baselineVolume)/baselineVolume*100):0;const exerciseVideo=exercise?youtubeEmbedUrl(exercise.videoUrl):undefined;const warmupVideo=workout?youtubeEmbedUrl(workout.warmupVideoUrl):undefined;

  if(authState!=="connected")return <main className="legal-shell sign-in">
    <header className="legal-header"><span className="wordmark"><span className="mark" aria-hidden="true"/>FORGE</span><a href="/privacy">Privacy Policy</a></header>
    <section className="legal-card">
      <p className="kicker">INVITE ONLY</p>
      <h1>Sign in to Forge</h1>
      <p>Use your approved Google account. Once we verify your email, you’ll be asked to connect Google Drive and Sheets to load your workouts and save your progress.</p>
      {notice && <p role="alert">{notice}</p>}
      {authState==="not_allowed" && <p role="alert">This account no longer has access. Choose another account or contact the owner.</p>}
      <a className="primary-action" href="/api/google/authorize?day=1">Continue with Google <span aria-hidden="true">→</span></a>
    </section>
  </main>;

  const isSectionView=view!=="workout" && view!=="summary";
  return <main className={`site-shell view-${view} program-${programId}${isSectionView?" section-shell":""}`}>
    <header className="app-header" data-owner={owner || undefined} data-resting={view==="workout"&&stage==="exercise"&&resting||undefined}><button className="wordmark" onClick={()=>selectSection(hasForgeFolder?"home":"import")} aria-label="Go to Forge start"><span className="mark" aria-hidden="true"/><span>FORGE</span></button>{view==="workout"?(stage==="exercise"&&resting?<div className="header-rest-timer" role="group" aria-label="Rest timer"><div className="rest-countdown"><small>REST</small><strong role="timer" aria-label="Rest time remaining">{formatTime(restLeft)}</strong></div><div className="rest-options" role="group" aria-label="Shorten rest"><button aria-label="Shorten rest to 30 seconds" disabled={restLeft<=30} onClick={()=>shortenRest(30)}>30s</button><button aria-label="Shorten rest to 60 seconds" disabled={restLeft<=60} onClick={()=>shortenRest(60)}>60s</button></div><button className="skip-rest" onClick={()=>setResting(false)}>Skip</button></div>:stage==="exercise"&&restComplete?<span className="rest-done" role="status">✓ Rest done</span>:<div className="session-progress"><span>{logs.length}/{totalSets} SETS</span><i><b style={{width:`${progress}%`}}/></i></div>):view==="summary"?<span className="week-pill">WEEK OF {weekLabel().toUpperCase()}</span>:null}<div className="header-actions">{view==="checkin"&&weightCheckInState==="ready"&&<button ref={weightTrigger} type="button" className="weight-checkin-button" aria-label="Weight Check-in" onClick={openWeightCheckIn}><span aria-hidden="true">⚖️</span><b>Weight Check-in</b></button>}{view==="checkin"&&checkInData?<a className="sheet-button" aria-label="Open sheet" href={checkInData.sheetUrl} target="_blank" rel="noreferrer"><span className="sheet-grid">▦</span><span className="sheet-text">Open sheet</span></a>:(view==="home"||view==="workout")&&workout?<a className="sheet-button" aria-label="Open sheet" href={workout.sheetUrl} target="_blank" rel="noreferrer"><span className="sheet-grid">▦</span><span className="sheet-text">Open sheet</span></a>:null}</div></header>
    {isSectionView && <nav className="top-tabs" aria-label="Forge sections"><button type="button" className={view==="import"?"active":""} aria-current={view==="import"?"page":undefined} onClick={()=>selectSection("import")}>Import</button><button type="button" className={view==="home"?"active":""} aria-current={view==="home"?"page":undefined} onClick={()=>selectSection("home")}>Workout</button><button type="button" className={view==="checkin"?"active":""} aria-current={view==="checkin"?"page":undefined} onClick={()=>selectSection("checkin")}>Check-in</button>
      {owner && <button type="button" className={view==="owner"?"active":""} aria-current={view==="owner"?"page":undefined} onClick={()=>selectSection("owner")}>Owner</button>}
    </nav>}
    {isSectionView&&googleEmail&&<div className="google-status section-account"><span className="green-dot"/><b>{googleEmail}</b><small>Google connected</small><button type="button" onClick={disconnect}>Disconnect</button></div>}
    {owner && view==="owner" && <AccessManager ownerEmail={googleEmail}/>}
    {weightDialogOpen&&<div className="weight-modal-backdrop"><button type="button" className="weight-modal-dismiss" aria-label="Close weight check-in" onClick={closeWeightCheckIn}/><div ref={weightDialog} className="weight-modal" role="dialog" aria-modal="true" aria-labelledby="weight-modal-title" aria-describedby="weight-modal-description"><form onSubmit={submitWeightCheckIn}><span className="weight-modal-emoji" aria-hidden="true">⚖️</span><p className="kicker">TODAY&apos;S CHECK-IN</p><h2 id="weight-modal-title">Log your weight</h2><p id="weight-modal-description">Add today’s weight to your Workout Check-in sheet.</p><label htmlFor="weight-value">Weight <small>lb</small></label><input ref={weightInput} id="weight-value" name="weight" type="number" inputMode="decimal" min="0.1" step="0.1" value={weightValue} onChange={event=>setWeightValue(event.target.value)} aria-invalid={Boolean(weightError)} aria-describedby={weightError?"weight-error":undefined} disabled={weightCheckInState==="saving"}/>{weightError&&<p id="weight-error" className="weight-error" role="alert">{weightError}</p>}<div className="weight-modal-actions"><button type="button" className="weight-cancel" onClick={closeWeightCheckIn} disabled={weightCheckInState==="saving"}>Cancel</button><button type="submit" className="weight-save" disabled={weightCheckInState==="saving"}>{weightCheckInState==="saving"?"Saving…":"Save weight"}</button></div></form></div></div>}
    {view!=="home"&&notice&&<div className="notice" role="alert">{notice}</div>}
    {view==="home"&&<section className="home-view">
      <div className="hero-copy-block"><div><div className="hero-kicker-row"><p className="kicker">WORKOUT PLAN</p>{weightCheckInState==="ready"&&<button ref={weightTrigger} type="button" className="weight-checkin-button" aria-label="Weight Check-in" onClick={openWeightCheckIn}><span aria-hidden="true">⚖️</span><b>Weight Check-in</b></button>}</div><h1>Your <span>week.</span></h1></div><p className="intro">Choose a training day.</p></div>
      {notice&&<div className="notice" role="alert">{notice}</div>}
      {<>
        <div className="day-grid" role="list" aria-label="Choose a workout day">{visibleWeeklyDays.map(item=>{const isToday=currentDay===item.day;return <button key={item.dayName} role="listitem" aria-label={`${item.dayName} workout${isToday?", today":""}`} className={`day-card ${selectedDay===item.day?"active":""} ${isToday?"current-day":""}`} onClick={()=>setSelectedDay(item.day)}><span className="day-card-top"><b>{item.dayName}</b><i>{item.workout!.accent}</i></span><span className="day-card-number">{String(item.day).padStart(2,"0")}</span><span className="day-card-type">{item.workout!.type}</span><span className="day-card-focus">{item.workout!.focus}</span><span className="day-card-meta"><b>{item.workout!.nextWeek?`Next: ${item.workout!.nextWeek}`:`${item.workout!.exercises.length} exercises`}</b><small>{item.workout!.previousDate?`Last: ${item.workout!.previousDate}`:"No previous date"}</small></span></button>})}</div>
        <div className="start-dock"><div><span>READY FOR</span><b>{selectedWeeklyDay?.workout?`${selectedWeeklyDay.dayName} · ${selectedWeeklyDay.workout.type}`:weeklyState==="loading"?"Loading your sheets…":"No workout sheets found"}</b></div><div className="start-actions">{selectedWeeklyDay?.continueWeek&&<button className="continue-action" onClick={()=>startWorkoutForDay(selectedDay,"continue")} disabled={syncState==="saving"}>Continue {selectedWeeklyDay.continueWeek}</button>}<button className="primary-action" onClick={()=>startWorkoutForDay(selectedDay)} disabled={syncState==="saving"||!workout||!selectedWeeklyDay?.available||weeklyState==="loading"}>{weeklyState==="loading"?"Loading sheets…":syncState==="saving"?"Starting…":"Start workout"} <span>→</span></button></div></div>
      </>}
      <div className="source-note"><span className="green-dot"/> New sessions create a Week tab in Google Sheets.</div>
    </section>}
    {view==="import"&&<section className="import-view">
      <div className="import-heading"><p className="kicker">PDF TO GOOGLE SHEETS</p><h1>Import a <span>plan.</span></h1><p>Convert a workout PDF into Google Sheets.</p></div>
      {importResult?<div className="import-result" aria-live="polite"><span className="finish-check">✓</span><p className="kicker">{importResult.existing?"ALREADY CONVERTED":importResult.partial?"PARTIAL CONVERSION":"CONVERSION COMPLETE"}</p><h2>{importResult.title}</h2><p>{importResult.createdSheets?.length?`${importResult.createdSheets.length} workout-day Sheets and Plan Notes were created.`:"The source PDF and Plan Notes were saved."} Review and edit everything directly in Google Drive.</p>{importResult.warnings.length>0&&<div className="import-warnings"><b>Review these notes</b><ul>{importResult.warnings.slice(0,8).map((warning,index)=><li key={`${warning}-${index}`}>{warning}</li>)}</ul>{importResult.warnings.length>8&&<small>Plus {importResult.warnings.length-8} more warnings in Plan Notes.</small>}</div>}<a className="folder-link" href={importResult.folderUrl} target="_blank" rel="noreferrer">Open workout folder</a><button type="button" className="import-again" onClick={()=>{setImportResult(null);setImportFile(null);setImportState("idle")}}>Convert another PDF</button></div>:<form className="import-card" onSubmit={submitPdfImport}><div className="import-step"><span>1</span><div><b>Workout PDF</b><small>PDF only · up to 20 MB</small></div></div><label className="pdf-drop" htmlFor="workout-pdf"><input id="workout-pdf" type="file" accept="application/pdf,.pdf" onChange={event=>{setImportFile(event.target.files?.[0]||null);setImportError("")}}/><strong>{importFile?importFile.name:"Select PDF"}</strong><small>{importFile?`${(importFile.size/1024/1024).toFixed(2)} MB`:"Plans and guides supported"}</small></label>{importError&&<p className="import-error" role="alert">{importError}</p>}<button className="convert-button" type="submit" disabled={importState==="saving"}>{importState==="saving"?<><span className="pulse-dot"/>Converting and publishing…</>:"Convert PDF"}</button><p className="import-disclosure">PDF sent to OpenAI for extraction. Original saved in Drive. Incomplete imports publish with warnings in Plan Notes.</p></form>}
    </section>}
    {view==="checkin"&&<section className="checkin-view">
      {checkInState==="loading"?<div className="checkin-loading" role="status"><span className="pulse-dot"/>Loading your check-in…</div>:checkInState==="error"?<div className="checkin-error"><p role="alert">{checkInError}</p><button type="button" onClick={()=>void loadCheckIn()}>Try again</button></div>:checkInData&&checkInStage==="landing"?<>
        <div className="checkin-heading"><p className="kicker">WEEKLY REFLECTION</p><h1>Check in.</h1><p>Review your week and set a goal.</p></div>
        <div className="checkin-meta" aria-label="Check-in details"><div><span>TODAY</span><strong>{displayDate(checkInData.date)}</strong></div><div><span>PREVIOUS</span><strong>{displayDate(checkInData.previousDate)}</strong></div><div><span>CHECK-IN</span><strong>Week {checkInData.weekNumber}</strong></div></div>
        <div className="checkin-start"><div><span className="analysis-tag">{checkInData.questions.length} QUESTIONS</span><p>Answers save when you finish.</p>{!checkInData.questions.length&&<p className="weight-error">No text questions were found in the Check-in sheet.</p>}</div><button type="button" className="primary-action" onClick={startCheckIn} disabled={!checkInData.questions.length}>Start check-in <span>→</span></button></div>
      </>:checkInData&&checkInStage==="questions"&&checkInAnswers[checkInStep]?<div className="question-shell">
        <div className="question-progress"><span>QUESTION {checkInStep+1} OF {checkInAnswers.length}</span><i><b style={{width:`${Math.round((checkInStep+1)/checkInAnswers.length*100)}%`}}/></i><strong>Week {checkInData.weekNumber}</strong></div>
        <div className="question-card"><p className="kicker">WEEKLY CHECK-IN</p><h1>{checkInAnswers[checkInStep].label.replace(/^Question\s*\d+\s*:\s*/i,"")}</h1><label htmlFor="checkin-answer">Your answer</label><textarea ref={checkInInput} id="checkin-answer" value={checkInAnswers[checkInStep].value} onChange={event=>updateCheckInAnswer(event.target.value)} placeholder="Write what comes to mind…" aria-invalid={Boolean(checkInError)} aria-describedby={checkInError?"checkin-answer-error":undefined}/>{checkInError&&<p id="checkin-answer-error" className="weight-error" role="alert">{checkInError}</p>}<div className="question-actions"><button type="button" className="checkin-back" onClick={()=>{if(checkInStep===0)setCheckInStage("landing");else setCheckInStep(step=>step-1);setCheckInError("")}}>{checkInStep===0?"Back to overview":"← Previous"}</button><button type="button" className="primary-action" onClick={advanceCheckIn} disabled={checkInState==="saving"}>{checkInState==="saving"?"Saving…":checkInStep===checkInAnswers.length-1?"Finish check-in":"Next question"}<span>→</span></button></div></div>
      </div>:checkInData&&checkInStage==="finish"?<div className="checkin-finish">
        <div className="summary-hero"><span className="finish-check">✓</span><p className="kicker">WEEK {checkInData.weekNumber} COMPLETE</p><h1>Check-in saved.</h1><p>{displayDate(checkInData.date)} · Your answers are safely in Google Sheets.</p></div>
        <div className="weight-summary"><div className="weight-summary-copy"><span className="analysis-tag">WEIGHT PROGRESS</span><h2>{checkInData.weightProgress.change===null?"Your starting point.":`${checkInData.weightProgress.change>0?"+":""}${checkInData.weightProgress.change.toFixed(1)} lb`}</h2><p>{checkInData.previousDate?`${displayDate(checkInData.previousDate)} to ${displayDate(checkInData.date)}`:`Weight entries through ${displayDate(checkInData.date)}`}</p><div className="weight-stats"><div><span>START</span><b>{checkInData.weightProgress.startWeight===null?"—":`${checkInData.weightProgress.startWeight} lb`}</b></div><div><span>LATEST</span><b>{checkInData.weightProgress.endWeight===null?"—":`${checkInData.weightProgress.endWeight} lb`}</b></div><div><span>ENTRIES</span><b>{checkInData.weightProgress.points.length}</b></div></div></div><div className="weight-chart-panel">{checkInData.weightProgress.points.length>=2?<WeightTrend points={checkInData.weightProgress.points}/>:<div className="weight-empty"><span>↗</span><b>{checkInData.weightProgress.points.length?"One weight entry in this period":"No weight entries in this period"}</b><p>Add another dated weight to see the trend.</p></div>}</div></div>
        <div className="summary-actions"><a href={checkInData.sheetUrl} target="_blank" rel="noreferrer">Review check-in sheet ↗</a><button type="button" className="primary-action" onClick={()=>setView("home")}>Back to workouts <span>→</span></button></div>
      </div>:null}
    </section>}
    {view==="workout"&&workout&&exercise&&stage==="warmup"&&<section className="workout-view stage-view"><div className="workout-titlebar"><div><span className="step-label">{workoutDayLabel(workout).toUpperCase()} · START HERE</span><h2>Warm up</h2><p>Prepare to move well before your working sets.</p></div><div className="workout-title-actions"><button className="exit-button" onClick={()=>setView("home")}>End later</button><button className="finish-button" onClick={goToFinish}>Finish</button></div></div><div className="stage-card"><div className="stage-video">{warmupVideo?<iframe className="video-frame" src={warmupVideo} title={`${workoutDayLabel(workout)} warm-up video`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/>:<div className="no-video"><b>No video linked</b><span>Add a YouTube hyperlink to “Warm Up Video” in the sheet.</span></div>}</div><div className="stage-copy"><span className="analysis-tag">WARM-UP</span><h2>Get ready for {workoutDayLabel(workout)}.</h2><p>Follow the video, then continue when you feel ready.</p><button className="primary-action" onClick={()=>setStage("exercise")}>Start exercises <span>→</span></button></div></div></section>}
    {view==="workout"&&workout&&exercise&&stage==="exercise"&&<section className="workout-view"><div className="workout-titlebar"><div><span className="step-label">{workoutDayLabel(workout).toUpperCase()} · {workout.type.toUpperCase()}</span><h2>{exercise.name}</h2><p>{exercise.order} · Exercise {exerciseIndex+1} of {workout.exercises.length}</p></div><div className="workout-title-actions"><button className="exit-button" onClick={()=>setView("home")}>End later</button><button className="finish-button" onClick={goToFinish}>Finish</button></div></div><div className="slide-card"><div className="demo-panel"><div className="demo-visual">{exerciseVideo?<iframe key={exercise.name} className="video-frame" src={exerciseVideo} title={`${exercise.name} exercise demonstration`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/>:<div className="no-video"><b>No video linked</b><span>Add a YouTube hyperlink to this exercise name in the sheet.</span></div>}</div><div className="cue"><span>COACHING CUE</span><p>{exercise.cue}</p></div></div><div className="entry-panel"><div className="set-line"><span>{currentSetLogged?"EDITING SET":"CURRENT SET"}</span><div>{Array.from({length:visibleSetCount}).map((_,index)=>{const targetSet=index+1;const saved=logs.some(item=>item.exercise===exercise.name&&item.set===targetSet);return <button key={targetSet} type="button" aria-label={`${saved?"Edit saved":"Select"} set ${targetSet}`} aria-pressed={targetSet===setNumber} className={`${saved?"done":""} ${targetSet===setNumber?"active":""}`} onClick={()=>selectSet(targetSet)}>{targetSet}</button>})}{visibleSetCount<MAX_SETS_PER_EXERCISE&&<button type="button" className="add-round" onClick={addRound} aria-label={`Add set ${visibleSetCount+1}`}>+</button>}</div></div><div className="metric-block"><label>{exercise.unit==="minutes"?"MINUTES":"REPS"} <small>Target {exercise.repRange}</small></label><div className="stepper"><button onClick={()=>setReps(Math.max(0,reps-1))} aria-label="Decrease reps">−</button><strong>{reps}</strong><button onClick={()=>setReps(reps+1)} aria-label="Increase reps">+</button></div></div>{exercise.unit!=="minutes"&&<div className="metric-block"><label>LOAD <small>{exercise.unit==="body"?(exercise.bodyLabel||"Bodyweight"):(currentSetLogged?"Saved value — adjust to edit":lastLoggedSet?`Last set ${lastLoggedSet.load} lb`:"Set today’s load")}</small></label>{exercise.unit==="body"?<div className="bodyweight-value">{exercise.bodyLabel||"BODYWEIGHT"}</div>:<div className="stepper"><button onClick={()=>setLoad(Math.max(0,load-5))} aria-label="Decrease load">−</button><strong>{load}<em>lb</em></strong><button onClick={()=>setLoad(load+5)} aria-label="Increase load">+</button></div>}</div>}<button className="log-set-button" onClick={saveSet} disabled={syncState==="saving"}><span>{currentSetLogged?"Save changes":`Log set ${setNumber}`}</span><b>{syncState==="saving"?"SAVING…":currentSetLogged?"UPDATE SET":exercise.rest?"SAVE + START REST":"SAVE + CONTINUE"} →</b></button><p className="sync-line"><span className={syncState==="saving"?"pulse-dot":"green-dot"}/>{syncState==="saving"?"Saving this set":"Session log saved"}</p></div></div><div className="exercise-rail">{workout.exercises.map((item,index)=>{const savedCount=Array.from({length:item.sets},(_,setIndex)=>setIndex+1).filter(set=>logs.some(log=>log.exercise===item.name&&log.set===set)).length;const done=hasEverySet(logs,item);return <button key={item.order} className={`${index===exerciseIndex?"active":""} ${done?"done":""}`} onClick={()=>goToExercise(index)}><span>{savedCount?`${savedCount}/${item.sets}`:item.order}</span><b>{item.name}</b></button>})}</div></section>}
    {view==="workout"&&workout&&stage==="finish"&&<section className="workout-view stage-view finish-view"><div className="workout-titlebar"><div><span className="step-label">{workoutDayLabel(workout).toUpperCase()} · FINAL STEP</span><h2>Cardio + notes</h2><p>Finish the session and send the details to {workout.lastDate}.</p></div><div className="workout-title-actions"><button className="exit-button" onClick={()=>setView("home")}>End later</button><button className="finish-button finish-submit-button" onClick={finishWorkout} disabled={syncState==="saving"}>{syncState==="saving"?"Saving…":"Save + finish"}</button></div></div><div className="finish-card"><div className="cardio-block"><span className="analysis-tag">CARDIO</span><h2>{workout.cardio}</h2><label className="cardio-check" htmlFor="cardio-completed"><input id="cardio-completed" aria-label="Mark cardio complete" type="checkbox" checked={cardioCompleted} onChange={event=>setCardioCompleted(event.target.checked)}/><span><b>{cardioCompleted?"Cardio completed":"Mark cardio complete"}</b><small>{cardioCompleted?"This will be saved as Completed.":"Unchecked will be saved as Skipped."}</small></span></label></div><div className="notes-block"><label htmlFor="session-notes">NOTES / OBSERVATIONS</label><textarea id="session-notes" value={notes} onChange={event=>setNotes(event.target.value)} placeholder="How did the workout feel?"/></div></div></section>}
    {view==="summary"&&workout&&<section className="summary-view"><div className="summary-hero"><span className="finish-check">✓</span><p className="kicker">WORKOUT COMPLETE</p><h1>Strong work.</h1><p>{workoutDayLabel(workout)} workout</p></div><div className="stats-grid"><div><span>WORKING SETS</span><strong>{logs.length}</strong><small>of {totalSets} planned</small></div><div><span>TRAINING VOLUME</span><strong>{(currentVolume/1000).toFixed(1)}k</strong><small>lb · logged</small></div><div><span>VS. LAST TIME</span><strong className={volumeChange>=0?"positive":""}>{volumeChange>=0?"+":""}{volumeChange}%</strong><small>matched loads</small></div><div><span>DURATION</span><strong>{duration}</strong><small>minutes</small></div></div><div className="analysis-card"><div><span className="analysis-tag">SESSION ANALYSIS</span><h2>{volumeChange>=3?"Ready to progress.":"Keep building."}</h2><p>{volumeChange>=3?"Volume is up. Add 5 lb only if every set reached the top of its rep range.":"Keep your working loads and add one clean rep before increasing weight."}</p></div></div><div className="summary-actions"><a href={workout.sheetUrl} target="_blank" rel="noreferrer">Open workout sheet</a><button className="primary-action" onClick={()=>selectSection("home")}>Back to workouts <span>→</span></button></div></section>}
    <footer className="site-footer"><span>FORGE</span><a href="/privacy">Privacy</a></footer>
  </main>
}
