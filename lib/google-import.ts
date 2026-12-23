import { forgeFolderQuery } from "./google-drive";
import { actualWorkoutDays, planNotesRows, safeDriveName, workoutSheetName, workoutWeekRows, type ImportedPlan } from "./workout-import";

const DRIVE_FOLDER = "application/vnd.google-apps.folder";
const DRIVE_SHEET = "application/vnd.google-apps.spreadsheet";

async function googleRequest(url: string, accessToken: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers:{ authorization:`Bearer ${accessToken}`, ...(init?.headers || {}) } });
  if (!response.ok) {
    let message = "Google Drive update failed";
    try { const data = await response.json() as { error?:{ message?:string } }; message = data.error?.message || message; } catch { /* non-JSON response */ }
    throw new Error(message);
  }
  return response;
}

async function googleJson<T>(url: string, accessToken: string, init?: RequestInit) {
  const headers=init?.body instanceof FormData?init.headers:{ "content-type":"application/json", ...(init?.headers || {}) };
  const response = await googleRequest(url, accessToken, { ...init, headers });
  return response.json() as Promise<T>;
}

export async function createForgeRootFolder(accessToken: string) {
  return googleJson<{id:string;name:string;webViewLink?:string}>("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",accessToken,{
    method:"POST",
    body:JSON.stringify({ name:"Forge", mimeType:DRIVE_FOLDER, parents:["root"], appProperties:{forgeManaged:"true"} }),
  });
}

export async function findOrCreateForgeRootFolder(accessToken:string) {
  const params=new URLSearchParams({q:forgeFolderQuery(),fields:"files(id,name,webViewLink,appProperties,createdTime)",pageSize:"100",orderBy:"createdTime"});
  const data=await googleJson<{files?:Array<{id:string;name:string;webViewLink?:string;appProperties?:Record<string,string>}>}>(`https://www.googleapis.com/drive/v3/files?${params}`,accessToken);
  const folders=data.files||[];
  return folders.find(folder=>folder.appProperties?.forgeManaged==="true")||folders[0]||createForgeRootFolder(accessToken);
}

export async function findImportedPlanByHash(accessToken: string, forgeFolderId: string, sha256: string) {
  const q = `'${forgeFolderId.replace(/'/g,"\\'")}' in parents and trashed = false and mimeType = '${DRIVE_FOLDER}' and appProperties has { key='forgePdfSha256' and value='${sha256}' }`;
  const params = new URLSearchParams({ q, fields:"files(id,name,webViewLink)", pageSize:"10" });
  const data = await googleJson<{files?:Array<{id:string;name:string;webViewLink?:string}>}>(`https://www.googleapis.com/drive/v3/files?${params}`,accessToken);
  return data.files?.[0];
}

export async function createWorkoutFolder(accessToken: string, forgeFolderId: string, provisionalName: string, sha256: string) {
  return googleJson<{id:string;name:string;webViewLink?:string}>("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",accessToken,{
    method:"POST",
    body:JSON.stringify({ name:safeDriveName(provisionalName), mimeType:DRIVE_FOLDER, parents:[forgeFolderId], appProperties:{forgeWorkoutPlan:"true",forgePdfSha256:sha256} }),
  });
}

export async function renameDriveFile(accessToken: string, fileId: string, name: string) {
  return googleJson<{id:string;name:string;webViewLink?:string}>(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,webViewLink`,accessToken,{
    method:"PATCH",
    body:JSON.stringify({ name:safeDriveName(name) }),
  });
}

export async function uploadSourcePdf(accessToken: string, folderId: string, filename: string, bytes: Uint8Array) {
  const pdfBytes=new Uint8Array(bytes.byteLength);pdfBytes.set(bytes);
  const form = new FormData();
  form.append("metadata",new Blob([JSON.stringify({name:safeDriveName(filename,"source.pdf"),parents:[folderId],appProperties:{forgeSourcePdf:"true"}})],{type:"application/json"}));
  form.append("file",new Blob([pdfBytes.buffer],{type:"application/pdf"}),safeDriveName(filename,"source.pdf"));
  return googleJson<{id:string;name:string;webViewLink?:string}>("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",accessToken,{method:"POST",body:form,headers:{}});
}

async function createSpreadsheetFile(accessToken: string, folderId: string, name: string) {
  return googleJson<{id:string;name:string;webViewLink?:string}>("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",accessToken,{
    method:"POST",
    body:JSON.stringify({ name:safeDriveName(name), mimeType:DRIVE_SHEET, parents:[folderId], appProperties:{forgeGeneratedWorkout:"true"} }),
  });
}

async function spreadsheetMetadata(accessToken:string,spreadsheetId:string) {
  return googleJson<{sheets?:Array<{properties?:{sheetId?:number;title?:string}}>}>(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`,accessToken);
}

async function configureSheets(accessToken:string,spreadsheetId:string,titles:string[]) {
  const metadata=await spreadsheetMetadata(accessToken,spreadsheetId);
  const initialId=metadata.sheets?.[0]?.properties?.sheetId ?? 0;
  const requests:unknown[]=[{updateSheetProperties:{properties:{sheetId:initialId,title:titles[0],gridProperties:{frozenRowCount:3}},fields:"title,gridProperties.frozenRowCount"}}];
  for(const title of titles.slice(1)) requests.push({addSheet:{properties:{title,gridProperties:{frozenRowCount:title==="Forge Plan"?0:3}}}});
  await googleJson(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,accessToken,{method:"POST",body:JSON.stringify({requests})});
  const updated=await spreadsheetMetadata(accessToken,spreadsheetId);
  const formatting=(updated.sheets||[]).flatMap(sheet=>{
    const sheetId=sheet.properties?.sheetId;
    if(sheetId===undefined)return [];
    return [
      {repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:3},cell:{userEnteredFormat:{textFormat:{bold:true},backgroundColor:{red:.13,green:.06,blue:.06}}},fields:"userEnteredFormat(textFormat,backgroundColor)"}},
      {updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex:0,endIndex:9},properties:{pixelSize:150},fields:"pixelSize"}},
    ];
  });
  if(formatting.length)await googleJson(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,accessToken,{method:"POST",body:JSON.stringify({requests:formatting})});
}

async function writeRanges(accessToken:string,spreadsheetId:string,data:Array<{range:string;values:Array<Array<string|number>>}>) {
  await googleJson(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,accessToken,{method:"POST",body:JSON.stringify({valueInputOption:"USER_ENTERED",data})});
}

function quoted(title:string){return `'${title.replace(/'/g,"''")}'`}

export async function createPlanNotesSheet(accessToken:string,folderId:string,plan:ImportedPlan,sourcePdfUrl:string) {
  const file=await createSpreadsheetFile(accessToken,folderId,"Plan Notes");
  await configureSheets(accessToken,file.id,["Plan Notes"]);
  await writeRanges(accessToken,file.id,[{range:`${quoted("Plan Notes")}!A1`,values:planNotesRows(plan,sourcePdfUrl)}]);
  return file;
}

export async function createWorkoutDaySheet(accessToken:string,folderId:string,plan:ImportedPlan,day:ImportedPlan["days"][number]) {
  const file=await createSpreadsheetFile(accessToken,folderId,workoutSheetName(day));
  const unique=new Map<number,typeof day.workouts[number]>();
  for(const workout of day.workouts)if(workout.exercises.length&&!unique.has(workout.week))unique.set(workout.week,workout);
  const workouts=[...unique.values()].sort((a,b)=>a.week-b.week);
  const titles=workouts.map(workout=>`Week ${workout.week}`);
  titles.push("Forge Plan");
  await configureSheets(accessToken,file.id,titles);
  const data=workouts.map(workout=>({range:`${quoted(`Week ${workout.week}`)}!A1`,values:workoutWeekRows(day,workout,plan.startDate)}));
  data.push({range:`${quoted("Forge Plan")}!A1`,values:[
    ["Schema Version",1],
    ["Plan",plan.title],
    ["Start Date",plan.startDate||""],
    ["Total Weeks",plan.totalWeeks],
    ["Repeating",plan.repeating?"TRUE":"FALSE"],
    ["Day",day.day],
    ["Weekday",day.weekday||""],
  ]});
  await writeRanges(accessToken,file.id,data);
  return file;
}

export async function publishImportedPlan(accessToken:string,folderId:string,plan:ImportedPlan,sourcePdfUrl:string) {
  const notes=await createPlanNotesSheet(accessToken,folderId,plan,sourcePdfUrl);
  const workouts=[];
  for(const day of actualWorkoutDays(plan)) workouts.push(await createWorkoutDaySheet(accessToken,folderId,plan,day));
  return {notes,workouts};
}
