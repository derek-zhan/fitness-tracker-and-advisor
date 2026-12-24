import { lt } from "drizzle-orm";
import { getDb } from "../db";
import { googleOauthStates } from "../db/schema";
import { deviceCookie, hashDeviceId } from "./device-auth";
import { googleClientId, pkceChallenge, randomOAuthValue } from "./google";
import { workoutScopes } from "./google-access";

export async function beginAuthorization(url: URL, deviceId: string, workoutDay: number, expectedEmail?: string) {
  const db = getDb();
  const state = randomOAuthValue();
  const codeVerifier = randomOAuthValue(48);
  const deviceIdHash = await hashDeviceId(deviceId);
  await db.delete(googleOauthStates).where(lt(googleOauthStates.expiresAt, Date.now()));
  await db.insert(googleOauthStates).values({
    state, deviceIdHash, codeVerifier, workoutDay, expectedEmail, expiresAt: Date.now() + 600_000,
  });
  const params = new URLSearchParams({
    client_id: googleClientId(), redirect_uri: url.origin + "/api/google/callback",
    response_type: "code", state, code_challenge: await pkceChallenge(codeVerifier),
    code_challenge_method: "S256", scope: "openid email", prompt: "select_account",
  });
  if (expectedEmail) {
    params.set("scope", ["openid", "email", ...workoutScopes].join(" "));
    params.set("access_type", "offline");
    params.set("prompt", "consent");
    params.set("login_hint", expectedEmail);
  }
  return new Response(null, { status: 302, headers: {
    location: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    "set-cookie": deviceCookie(deviceId, url.href), "cache-control": "no-store",
  } });
}
