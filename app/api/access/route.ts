import { eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { approvedGoogleAccounts, googleConnections } from "../../../db/schema";
import { allowedConnectionForRequest } from "../../../lib/device-auth";
import { accountEmail } from "../../../lib/google-access";
import { isOwnerGoogleEmail } from "../../../lib/owner-workouts";
import { accessTokenForDevice } from "../../../lib/google";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

async function manage(request: Request) {
  const { connection, deviceIdHash } = await allowedConnectionForRequest(request);
  if (!connection || !deviceIdHash || !isOwnerGoogleEmail(connection.email)) {
    return reply({ error: "Owner access required" }, 403);
  }
  if (!await accessTokenForDevice(deviceIdHash).catch(() => null)) {
    return reply({ error: "Reconnect Google to manage access." }, 401);
  }
  const db = getDb();
  if (request.method !== "GET") {
    if (request.headers.get("origin") !== new URL(request.url).origin ||
        request.headers.get("content-type") !== "application/json") {
      return reply({ error: "Invalid request" }, 403);
    }
    const body = await request.json().catch(() => null);
    const email = accountEmail(body?.email);
    if (!email || isOwnerGoogleEmail(email)) return reply({ error: "Enter a valid non-owner Google email." }, 400);
    if (request.method === "POST") {
      await db.insert(approvedGoogleAccounts).values({ email }).onConflictDoNothing();
    } else if (request.method === "DELETE") {
      await db.batch([
        db.delete(approvedGoogleAccounts).where(eq(approvedGoogleAccounts.email, email)),
        db.delete(googleConnections).where(eq(googleConnections.email, email)),
      ]);
    } else return reply({ error: "Unsupported method" }, 405);
  }
  const rows = await db.select().from(approvedGoogleAccounts).orderBy(approvedGoogleAccounts.email);
  return reply({ accounts: rows.map(row => row.email) });
}

export const GET = manage;
export const POST = manage;
export const DELETE = manage;
