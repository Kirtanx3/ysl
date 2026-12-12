import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthorizedUser } from "@/lib/auth";

async function AuthorizedContent({ children }: { children: React.ReactNode }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    redirect("/login");
  }
  if (!(await getAuthorizedUser())) redirect("/login");
  return children;
}

export default function AccessGate({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={null}><AuthorizedContent>{children}</AuthorizedContent></Suspense>;
}
