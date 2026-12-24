import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { approvedGoogleAccounts } from "../db/schema";
import { isOwnerGoogleEmail } from "./owner-workouts";

export async function isApprovedAccount(email: string) {
  if (isOwnerGoogleEmail(email)) return true;
  const [entry] = await getDb().select().from(approvedGoogleAccounts)
    .where(eq(approvedGoogleAccounts.email, email)).limit(1);
  return Boolean(entry);
}
