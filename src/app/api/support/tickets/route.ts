import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

interface TicketBody {
  organizationId?: string | null;
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
  priority?: "low" | "normal" | "high" | "urgent";
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`support-ticket:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: TicketBody;
  try {
    body = (await request.json()) as TicketBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = body.name?.trim() || "";
  const email = body.email?.trim().toLowerCase() || "";
  const subject = body.subject?.trim() || "";
  const message = body.message?.trim() || "";

  if (!name || !email || !email.includes("@") || !subject || !message) {
    return NextResponse.json(
      { error: "Name, valid email, subject, and message are required." },
      { status: 400 }
    );
  }

  const user = await getRequestUser(request);

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("support_tickets")
      .insert({
        organization_id: body.organizationId ?? null,
        user_id: user?.id ?? null,
        name,
        email,
        phone: body.phone?.trim() || "",
        subject,
        message,
        priority: body.priority || "normal",
        status: "open",
      })
      .select("id, status, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ticket: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not save support request. Please contact us on WhatsApp.",
      },
      { status: 503 }
    );
  }
}
