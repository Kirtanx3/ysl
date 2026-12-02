import { createClient } from "@/lib/supabase/server";

/**
 * Checks whether an email is permitted by ALLOWED_EMAILS.
 * If ALLOWED_EMAILS is unset or empty, any authenticated user is allowed.
 */
export function isEmailAllowed(email?: string | null): boolean {
  const raw = process.env.ALLOWED_EMAILS?.trim();
  if (!raw) return true;
  if (!email) return false;
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

/**
 * Returns the authenticated and team-authorized Supabase user, or null.
 */
export async function getAuthorizedUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !isEmailAllowed(user.email)) {
    return null;
  }
  return user;
}
