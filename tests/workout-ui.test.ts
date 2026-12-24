import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("finishing from the button serializes the logged set count, not the click event", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

  assert.match(source, /async function finishWorkout\(\)/);
  assert.match(source, /totalSets:logs\.length/);
  assert.doesNotMatch(source, /async function finishWorkout\(totalLogged/);
});

test("the final-stage finish action stays in the top action stack", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const finalStage = source.match(/stage==="finish"[^\n]+/)?.[0] ?? "";

  assert.match(finalStage, /className="workout-title-actions"[^]*className="finish-button finish-submit-button"/);
  assert.match(finalStage, /className="finish-button finish-submit-button" onClick=\{finishWorkout\}/);
  assert.doesNotMatch(finalStage, /className="notes-block"[^]*className="primary-action"/);
});

test("the local workout preview can reach and finish the review flow without Google", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

  assert.match(source, /if\(previewMode\)\{setSessionId\("local-preview-session"\)[^]*setStage\("warmup"\)[^]*setView\("workout"\)/);
  assert.match(source, /async function finishWorkout\(\)[^]*if\(previewMode\)\{[^]*setView\("summary"\)/);
});

test("an active workout can add and restore extra rounds up to six sets", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/workouts/route.ts", import.meta.url), "utf8");
  const entry = await readFile(new URL("../app/WorkoutEntry.tsx", import.meta.url), "utf8");

  assert.match(entry, /setCount < MAX_SETS_PER_EXERCISE && <button/);
  assert.match(entry, /className="add-round" onClick=\{props\.add\}/);
  assert.match(source, /visibleSetCount>=MAX_SETS_PER_EXERCISE/);
  assert.match(source, /matchingDraft\.setNumber<=MAX_SETS_PER_EXERCISE/);
  assert.match(route, /payload\.setNumber > MAX_SETS_PER_EXERCISE/);
});

test("home offers a labeled daily weight check-in dialog", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

  assert.match(source, />⚖️<\/span><b>Weight Check-in<\/b>/);
  assert.match(source, /className="hero-kicker-row"[^]*WORKOUT PLAN[^]*Weight Check-in/);
  assert.match(source, /view==="checkin"&&weightCheckInState==="ready"/);
  assert.doesNotMatch(source, /\(view==="home"\|\|view==="checkin"\)&&weightCheckInState==="ready"/);
  assert.match(source, /role="dialog" aria-modal="true"/);
  assert.match(source, /type="number" inputMode="decimal" min="0\.1" step="0\.1"/);
  assert.match(source, /protectedFetch\("\/api\/weight-check-in"/);
});

test("section tabs occupy an independent responsive row and never overlay the header", async () => {
  const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const styles=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(source, /<\/header>\s*\{isSectionView && <nav className="top-tabs"/);
  assert.match(styles,/\.top-tabs\{position:static;display:flex;gap:4px;width:min\(100%,520px\)/);
  assert.match(styles,/\.site-shell\.section-shell\{display:flex;flex-direction:column;min-height:100dvh;height:auto;overflow:visible\}/);
  assert.match(styles,/\.top-tabs button\{flex:1 1 0;min-width:0;min-height:44px/);
  assert.doesNotMatch(styles,/\.top-tabs\{position:absolute/);
  assert.doesNotMatch(styles,/\.app-header[^{}]*\.top-tabs/);
});

test("home highlights the workout matching the visitor's current weekday", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.match(source, /function currentWorkoutDay\(now=new Date\(\)\)\{return now\.getDay\(\)\|\|7\}/);
  assert.match(source, /const isToday=currentDay===item\.day/);
  assert.match(source, /isToday\?"current-day":""/);
  assert.doesNotMatch(source, /isToday\?"TODAY"/);
  assert.match(styles, /\.program-weekly7 \.day-card\.current-day\{/);
});

test("approved users can import a PDF into an automatically managed Forge folder", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const statusRoute = await readFile(new URL("../app/api/google/status/route.ts", import.meta.url), "utf8");

  assert.match(source, />Import<\/button>/);
  assert.match(source, /useState<View>\("import"\)/);
  assert.match(source, /setView\(foundForgeFolder\?"home":"import"\)/);
  assert.ok(source.indexOf(">Import</button>")<source.indexOf(">Workout</button>"));
  assert.match(statusRoute, /hasForgeDriveFolder\(accessToken\)/);
  assert.match(statusRoute, /hasForgeFolder/);
  assert.match(source, /accept="application\/pdf,\.pdf"/);
  assert.doesNotMatch(source, /className="automatic-folder"/);
  assert.match(source, /Original saved in Drive/);
  const importRoute=await readFile(new URL("../app/api/workouts/import/route.ts",import.meta.url),"utf8");
  assert.match(importRoute,/await uploadSourcePdf\(accessToken,createdFolder.id,sourceName,bytes\)/);
  assert.doesNotMatch(source, /Google Picker/);
  assert.match(source, /protectedFetch\("\/api\/workouts\/import"/);
  assert.match(source, /Open workout folder/);
  assert.match(source, /warnings\.slice\(0,8\)/);
});

test("mobile PDF import keeps controls compact without clipping errors or disclosure",async()=>{
  const styles=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(styles,/\.section-shell \.app-header\{height:52px;min-height:52px/);
  assert.match(styles,/\.pdf-drop\{min-height:90px;margin-bottom:10px/);
  assert.match(styles,/\.convert-button\{min-height:48px;margin-top:12px/);
  assert.match(styles,/\.import-disclosure\{margin:8px 0 0;font-size:12px/);
  assert.doesNotMatch(styles,/\.site-shell\.view-import\{[^}]*overflow:hidden/);
});

test("all four tabs use one stable header and a shared account menu",async()=>{
  const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const styles=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(source,/const isSectionView=view!=="workout" && view!=="summary"/);
  assert.equal((source.match(/className="account-menu"/g)||[]).length,1);
  assert.equal((source.match(/className="google-status"/g)||[]).length,0);
  assert.match(source,/function selectSection\(next:SectionView\)\{\s*window.scrollTo\(0,0\)/);
  assert.match(styles,/\.section-shell \.top-tabs\{margin:8px 0 0\}/);
  assert.match(styles,/\.section-shell \.mark\{width:30px;height:30px\}/);
  assert.match(styles,/html\{scrollbar-gutter:stable both-edges\}/);
  assert.match(styles,/\.site-shell\.section-shell\{max-width:920px;width:100%;margin-inline:auto\}/);
  assert.doesNotMatch(styles,/\.view-(?:home|import|checkin|owner) \.app-header\{/);
  assert.doesNotMatch(styles,/\.view-(?:home|import|checkin|owner) \.top-tabs\{/);
});

test("workout results preserve the metrics and actions in a compact mobile layout",async()=>{
  const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const styles=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(source,/view==="summary"&&workout&&<section className="summary-view"[^]*WORKING SETS[^]*TRAINING VOLUME[^]*VS. LAST TIME[^]*DURATION/);
  assert.match(source,/Open workout sheet[^]*Back to workouts/);
  assert.match(styles,/\.view-summary \.summary-view\{padding:16px 0 8px\}/);
  assert.match(styles,/\.view-summary \.summary-actions \.primary-action\{min-height:48px/);
  assert.doesNotMatch(styles,/\.view-summary[^{}]*\{[^}]*overflow:hidden/);
});

test("rest timer lives in the workout header and can be repeatedly reset without blocking exercise navigation",async()=>{
  const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const styles=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
  assert.match(source,/<header className="app-header"[^]*className="header-rest-timer"[^]*<\/header>/);
  assert.match(source,/onClick=\{\(\)=>startRest\(30\)\}/);
  assert.match(source,/onClick=\{\(\)=>startRest\(60\)\}/);
  assert.match(source,/function startRest\(seconds:number\)\{restEndsAt.current=currentTime\(\)\+seconds\*1000;setRestComplete\(false\);setRestLeft\(seconds\);setResting\(true\)/);
  assert.doesNotMatch(source,/disabled=\{restLeft/);
  assert.match(source,/stage==="exercise"&&\(resting\|\|restComplete\)\?<div className="header-rest-timer"/);
  assert.doesNotMatch(source,/className="timer-sheet"|window.alert\("Rest complete/);
  assert.doesNotMatch(styles,/\.header-rest-timer[^{}]*\{[^}]*position:(fixed|absolute)/);
  assert.match(styles,/\.header-rest-timer button\{[^}]*min-height:44px/);
  assert.match(source,/function goToExercise\(index:number[^]*?selectSet\(targetSet,index,sessionLogs\)/);
});
