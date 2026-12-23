import { env } from "cloudflare:workers";
import { importedPlanJsonSchema, importedPlanPrompt, normalizeImportedPlan, type ImportedPlan } from "./workout-import";

const workerEnv = env as unknown as Record<string, string | undefined>;

function base64(bytes: Uint8Array) {
  let binary="";
  for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(bytes.length,offset+0x8000)));
  return btoa(binary);
}

function responseText(data:unknown) {
  const response=data&&typeof data==="object"?data as {output?:Array<{type?:string;content?:Array<{type?:string;text?:string;refusal?:string}>}>;error?:{message?:string};incomplete_details?:{reason?:string}}:{};
  for(const item of response.output||[])for(const content of item.content||[]){
    if(content.type==="refusal"&&content.refusal)throw new Error(`The workout document could not be converted: ${content.refusal}`);
    if(content.type==="output_text"&&content.text)return content.text;
  }
  throw new Error(response.error?.message||response.incomplete_details?.reason||"The workout document did not return a usable conversion");
}

export async function extractWorkoutPlan(bytes:Uint8Array,filename:string):Promise<ImportedPlan> {
  const apiKey=workerEnv.OPENAI_API_KEY;
  if(!apiKey)throw new Error("OPENAI_API_KEY is not configured");
  const model=workerEnv.OPENAI_WORKOUT_IMPORT_MODEL||"gpt-6.3-astra";
  const response=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",
    headers:{authorization:`Bearer ${apiKey}`,"content-type":"application/json"},
    body:JSON.stringify({
      model,
      store:false,
      input:[{role:"user",content:[
        {type:"input_file",filename,file_data:`data:application/pdf;base64,${base64(bytes)}`,detail:"high"},
        {type:"input_text",text:importedPlanPrompt()},
      ]}],
      text:{format:{type:"json_schema",name:"forge_workout_plan",description:"A seven-day workout plan extracted from an untrusted PDF",strict:true,schema:importedPlanJsonSchema}},
    }),
  });
  const data=await response.json();
  if(!response.ok){
    const message=data&&typeof data==="object"?(data as {error?:{message?:string}}).error?.message:undefined;
    throw new Error(message||"Workout conversion failed");
  }
  let parsed:unknown;
  try{parsed=JSON.parse(responseText(data))}catch(error){if(error instanceof SyntaxError)throw new Error("Workout conversion returned invalid structured data");throw error}
  return normalizeImportedPlan(parsed,filename);
}
