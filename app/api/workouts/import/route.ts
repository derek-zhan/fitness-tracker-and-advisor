import { allowedConnectionForRequest } from "../../../../lib/device-auth";
import { accessTokenForDevice, GoogleReauthorizationRequiredError } from "../../../../lib/google";
import { createForgeRootFolder, createWorkoutFolder, findImportedPlanByHash, findOrCreateForgeRootFolder, publishImportedPlan, renameDriveFile, uploadSourcePdf } from "../../../../lib/google-import";
import { extractWorkoutPlan } from "../../../../lib/openai-import";
import { MAX_PDF_BYTES, normalizeImportedPlan, safeDriveName } from "../../../../lib/workout-import";

function hex(bytes:ArrayBuffer){return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,"0")).join("")}

export async function POST(request:Request){
  let createdFolder:{id:string;name:string;webViewLink?:string}|undefined;
  try{
    const identity=await allowedConnectionForRequest(request);
    if(!identity.deviceIdHash)return Response.json({error:"Connect Google before importing",code:"google_auth_required"},{status:401});
    const accessToken=await accessTokenForDevice(identity.deviceIdHash);
    if(!accessToken)return Response.json({error:"Connect Google before importing",code:"google_auth_required"},{status:401});
    const form=await request.formData();
    const file=form.get("pdf");
    if(!(file instanceof File))return Response.json({error:"Choose a PDF to convert"},{status:400});
    if(file.size<5||file.size>MAX_PDF_BYTES)return Response.json({error:"PDF files must be between 5 bytes and 20 MB"},{status:413});
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(new TextDecoder().decode(bytes.subarray(0,5))!=="%PDF-")return Response.json({error:"The selected file is not a valid PDF"},{status:400});
    let forgeFolder=await findOrCreateForgeRootFolder(accessToken);
    let forgeFolderId=forgeFolder.id;
    const sha256=hex(await crypto.subtle.digest("SHA-256",bytes));
    const duplicate=await findImportedPlanByHash(accessToken,forgeFolderId,sha256);
    if(duplicate)return Response.json({existing:true,folderId:duplicate.id,title:duplicate.name,folderUrl:duplicate.webViewLink||`https://drive.google.com/drive/folders/${duplicate.id}`,warnings:["This exact PDF was already converted. Forge opened the existing workout folder instead."]});
    const sourceName=safeDriveName(file.name.endsWith(".pdf")?file.name:`${file.name}.pdf`,"source.pdf");
    try{createdFolder=await createWorkoutFolder(accessToken,forgeFolderId,sourceName.replace(/\.pdf$/i,""),sha256)}catch(error){
      if(!/permission|insufficient|not found/i.test(error instanceof Error?error.message:""))throw error;
      forgeFolder=await createForgeRootFolder(accessToken);
      forgeFolderId=forgeFolder.id;
      createdFolder=await createWorkoutFolder(accessToken,forgeFolderId,sourceName.replace(/\.pdf$/i,""),sha256);
    }
    const folderUrl=createdFolder.webViewLink||`https://drive.google.com/drive/folders/${createdFolder.id}`;
    const source=await uploadSourcePdf(accessToken,createdFolder.id,sourceName,bytes);
    let partial=false;
    let plan;
    try{plan=await extractWorkoutPlan(bytes,sourceName)}catch(error){
      partial=true;
      plan=normalizeImportedPlan({title:sourceName.replace(/\.pdf$/i,""),days:[],warnings:[`Automatic extraction could not finish: ${error instanceof Error?error.message:"Unknown conversion error"}`]},sourceName);
    }
    await renameDriveFile(accessToken,createdFolder.id,plan.title);
    const published=await publishImportedPlan(accessToken,createdFolder.id,plan,source.webViewLink||`https://drive.google.com/file/d/${source.id}/view`);
    return Response.json({
      partial,
      folderId:createdFolder.id,
      title:plan.title,
      folderUrl,
      warnings:plan.warnings,
      createdSheets:published.workouts.map(file=>file.name),
      notesSheet:published.notes.name,
    },{status:partial?207:201});
  }catch(error){
    if(error instanceof GoogleReauthorizationRequiredError)return Response.json({error:"Reconnect Google to import PDFs",code:"google_reauthorize_required"},{status:401});
    const body:{error:string;folderUrl?:string}={error:error instanceof Error?error.message:"Workout PDF could not be converted"};
    if(createdFolder)body.folderUrl=createdFolder.webViewLink||`https://drive.google.com/drive/folders/${createdFolder.id}`;
    return Response.json(body,{status:500});
  }
}
