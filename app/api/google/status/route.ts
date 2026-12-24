import { allowedConnectionForRequest, deviceCookie, deviceIdFromRequest } from "../../../../lib/device-auth";
import { accessTokenForDevice, GoogleReauthorizationRequiredError, hasForgeDriveFolder } from "../../../../lib/google";
import { isOwnerGoogleEmail } from "../../../../lib/owner-workouts";

export async function GET(request: Request) {
  const result = await allowedConnectionForRequest(request);
  if (result.status === "not_allowed") return Response.json({ status:"not_allowed", connected:false }, {status:403});
  if (!result.connection || !result.deviceIdHash) return Response.json({ status:"disconnected", connected:false });
  try {
    const accessToken=await accessTokenForDevice(result.deviceIdHash);
    if(!accessToken)return Response.json({ status:"disconnected", connected:false });
    const hasForgeFolder=await hasForgeDriveFolder(accessToken);
    const headers = new Headers({ "cache-control":"no-store" });
    const deviceId = deviceIdFromRequest(request);
    if (deviceId) headers.set("set-cookie", deviceCookie(deviceId, request.url));
    return Response.json({ status:"connected", connected:true, email:result.connection.email, hasForgeFolder, personalPrograms:isOwnerGoogleEmail(result.connection.email) }, { headers });
  } catch (error) {
    if (error instanceof GoogleReauthorizationRequiredError) return Response.json({ status:"reauthorization_required", connected:false }, { status:401 });
    throw error;
  }
}
