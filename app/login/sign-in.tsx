"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Provider = "google" | "linkedin_oidc";

function GoogleMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    </span>
  );
}

function LinkedInMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <path
          fill="#0A66C2"
          d="M22.22 0H1.77C.79 0 0 .77 0 1.72v20.55C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.72C24 .77 23.2 0 22.22 0zM7.12 20.45H3.55V9h3.57v11.45zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zm15.11 13.02h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28z"
        />
      </svg>
    </span>
  );
}

export default function SignIn() {
  const reason = useSearchParams().get("error");
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [failed, setFailed] = useState(false);

  async function signIn(provider: Provider) {
    setBusy(provider);
    setFailed(false);
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          ...(provider === "linkedin_oidc" ? { scopes: "openid profile email" } : {}),
        },
      });
      if (!error) return;
    } catch {
      // Show the same retry message for network and provider failures.
    }
    setFailed(true);
    setBusy(null);
  }

  const disabled = !configured || busy !== null;

  return (
    <>
      <div className="signin-stack">
        <button type="button" className="launch launch-brand disabled:opacity-60" disabled={disabled} onClick={() => signIn("google")}>
          <GoogleMark />
          {busy === "google" ? "Opening Google…" : "Continue with Google"}
        </button>
        <button type="button" className="launch launch-brand disabled:opacity-60" disabled={disabled} onClick={() => signIn("linkedin_oidc")}>
          <LinkedInMark />
          {busy === "linkedin_oidc" ? "Opening LinkedIn…" : "Continue with LinkedIn"}
        </button>
      </div>
      {!configured && <p className="mt-3 text-sm">Sign-in isn’t configured on this installation.</p>}
      {reason === "unauthorized" && <p role="alert">This account doesn’t have access to the workspace.</p>}
      {(failed || reason === "auth_failed") && <p role="alert">Sign-in failed. Please try again.</p>}
    </>
  );
}
