import { NextResponse } from "next/server";
import { sanitizeNextPath } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const url = new URL(request.url);
  const rawNext = url.searchParams.get("next");
  const target = rawNext ? sanitizeNextPath(rawNext) : "/login";

  return NextResponse.redirect(`${url.origin}${target}`, { status: 303 });
}
