import { deviceIdFromRequest, newDeviceId } from "../../../../lib/device-auth";
import { beginAuthorization } from "../../../../lib/google-authorization";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const day = Math.min(7, Math.max(1, Number(url.searchParams.get("day")) || 1));
  return beginAuthorization(url, deviceIdFromRequest(request) || newDeviceId(), 200 + day);
}
