import { eq, isNull, or } from "drizzle-orm";
import { templates } from "@/drizzle/schema";

// Templates a user may use: the built-in ones and their own uploads
export function templateUsableBy(userId: string) {
  return or(isNull(templates.userId), eq(templates.userId, userId));
}
