import assert from "node:assert/strict";
import test from "node:test";
import { actualWorkoutDays, normalizeImportedPlan, planNotesRows, safeDriveName, workoutSheetName, workoutWeekRows } from "../lib/workout-import.ts";

test("normalizes a public PDF conversion into seven schedule days",()=>{
  const plan=normalizeImportedPlan({
    title:"Coach / Plan",
    totalWeeks:4,
    days:[
      {day:1,weekday:"Monday",kind:"workout",title:"Lower A",notes:"",workouts:[{week:1,phase:"Phase 1",name:"Lower A",exercises:[{order:"1",name:"Hip Thrust",sets:3,repRange:"8-10",restSeconds:120,cue:"Ribs down",effort:"2 RIR",perSide:false}]}]},
      {day:2,weekday:"Tuesday",kind:"cardio",title:"Easy cardio",notes:"20 minutes",workouts:[]},
      {day:3,weekday:"Wednesday",kind:"rest",title:"Rest",notes:"Walk and recover",workouts:[]},
    ],
    warnings:[],
  },"source.pdf");
  assert.equal(plan.title,"Coach - Plan");
  assert.equal(plan.days.length,7);
  assert.deepEqual(actualWorkoutDays(plan).map(day=>day.day),[1]);
  assert.equal(workoutSheetName(plan.days[0]),"Workout Monday");
  assert.match(plan.warnings.join(" "),/Day 7 was not found/);
});

test("publishes incomplete exercises without inventing missing values",()=>{
  const plan=normalizeImportedPlan({
    title:"Incomplete",
    days:[{day:1,weekday:null,kind:"workout",title:"Day one",notes:"",workouts:[{week:1,phase:"",name:"Workout",exercises:[{order:"",name:"Split Squat",sets:null,repRange:"",restSeconds:null,cue:"",effort:"",perSide:true}]}]}],
  },"source.pdf");
  const exercise=plan.days[0].workouts[0].exercises[0];
  assert.equal(exercise.sets,null);
  assert.equal(exercise.repRange,"");
  assert.equal(exercise.restSeconds,null);
  assert.equal(workoutSheetName(plan.days[0]),"Workout Day 1");
  assert.match(plan.warnings.join(" "),/missing a set count/);
  assert.match(plan.warnings.join(" "),/missing a rep target/);
  assert.match(plan.warnings.join(" "),/missing a rest time/);
});

test("keeps cardio and rest in Plan Notes but out of workout sheets",()=>{
  const plan=normalizeImportedPlan({title:"Weekly",days:[
    {day:1,weekday:"Monday",kind:"cardio",title:"Bike",notes:"20 min",workouts:[]},
    {day:2,weekday:"Tuesday",kind:"rest",title:"Rest",notes:"Sleep",workouts:[]},
  ]},"source.pdf");
  assert.equal(actualWorkoutDays(plan).length,0);
  const rows=planNotesRows(plan,"https://drive.example/source");
  assert.ok(rows.some(row=>row.includes("Bike")));
  assert.ok(rows.some(row=>row.includes("20 min")));
  assert.ok(rows.some(row=>row.includes("Rest")));
});

test("builds a Forge-compatible Week tab",()=>{
  const plan=normalizeImportedPlan({title:"Weekly",days:[{day:1,weekday:"Monday",kind:"workout",title:"Lower",notes:"",workouts:[{week:1,phase:"",name:"Lower",exercises:[{order:"A1",name:"Hip Thrust",sets:3,repRange:"8-12",restSeconds:90,cue:"Control",effort:"",perSide:false}]}]}]},"source.pdf");
  const rows=workoutWeekRows(plan.days[0],plan.days[0].workouts[0],null);
  assert.deepEqual(rows[2].slice(1),["Order","Exercise","Quick Cues","Volume","Reps","Load","Comments","Rest"]);
  assert.equal(rows[3][2],"Hip Thrust");
  assert.equal(rows[3][4],"3 x 8-12");
  assert.equal(rows[3][8],"90s");
  assert.ok(rows.some(row=>row.includes("Cardio")));
  assert.ok(rows.some(row=>row.includes("Notes / Observations")));
});

test("sanitizes Drive folder and file names",()=>{
  assert.equal(safeDriveName(" /My\\Plan/ "),"-My-Plan-");
  assert.equal(safeDriveName("...","Fallback"),"Fallback");
});
