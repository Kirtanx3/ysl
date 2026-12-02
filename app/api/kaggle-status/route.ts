import { NextRequest } from "next/server";
import { getAuthorizedUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const user = await getAuthorizedUser();
    if (!user) {
      return Response.json({ online: false }, { status: 401 });
    }
  }

  const paramUrl = req.nextUrl.searchParams.get("url") || "";
  const rawUrl = paramUrl || process.env.KAGGLE_API_URL || "";
  const kaggleUrl = rawUrl.trim().replace(/\/+$/, "");

  if (!/^https?:\/\/.+/.test(kaggleUrl)) {
    return Response.json({ online: false });
  }

  try {
    const res = await fetch(`${kaggleUrl}/health`, {
      headers: { "ngrok-skip-browser-warning": "true" },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) {
      return Response.json({ online: false });
    }
    const data = await res.json().catch(() => ({}));
    return Response.json({
      online: true,
      model: typeof data?.model === "string" ? data.model : undefined,
    });
  } catch {
    return Response.json({ online: false });
  }
}
