// Beskyttet endpoint til Vercel Cron / GitHub Action.
// Sæt CRON_SECRET i env for at beskytte mod uautoriserede kald.

import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (secret && auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { runSync } = await import("@/lib/sync");
  const result = await runSync();
  return NextResponse.json(result);
}
