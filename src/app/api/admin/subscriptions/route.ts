import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAdminDataClient, requirePlatformAdmin } from "@/lib/auth-server";
import {
  calculateActivationDates,
  computeSubscriptionState,
  MANUAL_PAYMENT_METHODS,
  type ManualDurationPreset,
  type ManualPaymentMethod,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type AdminSubscriptionPayload =
  | {
      action: "activate_or_extend";
      userId: string;
      planName: string;
      durationPreset: ManualDurationPreset;
      customDays?: number;
      amountPaid?: number;
      paymentMethod?: ManualPaymentMethod;
      note?: string;
    }
  | {
      action: "deactivate";
      userId: string;
    };

const VALID_PRESETS: ManualDurationPreset[] = [
  "1m",
  "3m",
  "12m",
  "2m_trial",
  "custom",
];

export async function GET(request: Request) {
  const adminCtx = await requirePlatformAdmin(request);
  if (!adminCtx) {
    return NextResponse.json(
      { error: "Platform administrator access required." },
      { status: 403 }
    );
  }

  const admin = await getAdminDataClient(request);
  const [profilesRes, subsRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("manual_subscriptions")
      .select("*")
      .order("expires_at", { ascending: true })
      .limit(1000),
  ]);

  if (profilesRes.error) {
    return NextResponse.json(
      { error: profilesRes.error.message },
      { status: 500 }
    );
  }

  const subByUserId = new Map<string, ManualSubscriptionRecord>();
  for (const row of (subsRes.data as ManualSubscriptionRecord[] | null) ?? []) {
    subByUserId.set(row.user_id, row);
  }

  const now = new Date();
  const customers = (profilesRes.data ?? []).map((profile) => {
    const subscription = subByUserId.get(profile.id) ?? null;
    return {
      profile,
      subscription,
      computed: computeSubscriptionState(subscription, now),
    };
  });

  return NextResponse.json({
    server_time: now.toISOString(),
    customers,
  });
}

export async function POST(request: Request) {
  const adminCtx = await requirePlatformAdmin(request);
  if (!adminCtx) {
    return NextResponse.json(
      { error: "Platform administrator access required." },
      { status: 403 }
    );
  }

  let body: AdminSubscriptionPayload;
  try {
    body = (await request.json()) as AdminSubscriptionPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const admin = await getAdminDataClient(request);
  const ip = getClientIp(request);
  const now = new Date();

  if (body.action === "activate_or_extend") {
    const userId = body.userId?.trim();
    const planName = body.planName?.trim();
    const durationPreset = body.durationPreset;

    if (!userId) {
      return NextResponse.json(
        { error: "User is required." },
        { status: 400 }
      );
    }
    if (!planName) {
      return NextResponse.json(
        { error: "Plan name is required." },
        { status: 400 }
      );
    }
    if (!VALID_PRESETS.includes(durationPreset)) {
      return NextResponse.json(
        { error: "Invalid duration preset." },
        { status: 400 }
      );
    }

    const customDays =
      durationPreset === "custom" ? Number(body.customDays ?? 0) : undefined;
    if (
      durationPreset === "custom" &&
      (!Number.isFinite(customDays) || (customDays ?? 0) < 1 || (customDays ?? 0) > 3650)
    ) {
      return NextResponse.json(
        { error: "Custom days must be between 1 and 3650." },
        { status: 400 }
      );
    }

    const amountPaid = Number(body.amountPaid ?? 0);
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      return NextResponse.json(
        { error: "Amount paid must be 0 or greater." },
        { status: 400 }
      );
    }

    const paymentMethod: ManualPaymentMethod = MANUAL_PAYMENT_METHODS.includes(
      body.paymentMethod as ManualPaymentMethod
    )
      ? (body.paymentMethod as ManualPaymentMethod)
      : "other";

    const note = typeof body.note === "string" ? body.note.trim() : "";

    const { data: existing, error: fetchError } = await admin
      .from("manual_subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message },
        { status: 500 }
      );
    }

    const { startsAt, expiresAt, status, extendedFromExisting } =
      calculateActivationDates({
        existing: existing as ManualSubscriptionRecord | null,
        durationPreset,
        customDays,
        now,
      });

    const { data: saved, error: saveError } = await admin
      .from("manual_subscriptions")
      .upsert(
        {
          user_id: userId,
          plan_name: planName,
          status,
          starts_at: startsAt,
          expires_at: expiresAt,
          amount_paid: amountPaid,
          payment_method: paymentMethod,
          note,
          activated_by: adminCtx.user.id,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (saveError || !saved) {
      return NextResponse.json(
        { error: saveError?.message ?? "Failed to save subscription." },
        { status: 500 }
      );
    }

    await recordAuditLog({
      actorUserId: adminCtx.user.id,
      action: extendedFromExisting
        ? "admin.manual_subscription_extended"
        : "admin.manual_subscription_activated",
      resourceType: "manual_subscription",
      resourceId: saved.id,
      metadata: {
        target_user_id: userId,
        plan_name: planName,
        duration_preset: durationPreset,
        custom_days: customDays ?? null,
        amount_paid: amountPaid,
        payment_method: paymentMethod,
        expires_at: expiresAt,
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      ok: true,
      extendedFromExisting,
      subscription: saved,
      computed: computeSubscriptionState(saved as ManualSubscriptionRecord, now),
    });
  }

  if (body.action === "deactivate") {
    const userId = body.userId?.trim();
    if (!userId) {
      return NextResponse.json(
        { error: "User is required." },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("manual_subscriptions")
      .update({
        status: "expired",
        expires_at: now.toISOString(),
        activated_by: adminCtx.user.id,
      })
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        { error: "Subscription record not found for this user." },
        { status: 404 }
      );
    }

    await recordAuditLog({
      actorUserId: adminCtx.user.id,
      action: "admin.manual_subscription_deactivated",
      resourceType: "manual_subscription",
      resourceId: updated.id,
      metadata: {
        target_user_id: userId,
        deactivated_at: now.toISOString(),
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      ok: true,
      subscription: updated,
      computed: computeSubscriptionState(updated as ManualSubscriptionRecord, now),
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
