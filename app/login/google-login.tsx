"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function GoogleLogin() {
  const reason = useSearchParams().get("error");
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (!error) return;
    } catch {
      // Show the same retry message for network and provider failures.
    }
    setFailed(true);
    setBusy(false);
  }

  return <>
    <button type="button" className="launch disabled:opacity-60" disabled={!configured || busy} onClick={signIn}>
      {busy ? "Opening Google…" : "Continue with Google"}
    </button>
    {!configured && <p className="mt-3 text-sm">Google sign-in isn’t configured on this installation.</p>}
    {reason === "unauthorized" && <p role="alert">This account doesn’t have access to the workspace.</p>}
    {(failed || reason === "auth_failed") && <p role="alert">Google sign-in failed. Please try again.</p>}
  </>;
}
