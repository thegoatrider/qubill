import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { isServiceRoleConfigured } from "@/lib/config";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

const TRIAL_DAYS = 45;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`claim-trial:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let organizationId: string | undefined;
  try {
    const body = (await request.json()) as { organizationId?: string };
    organizationId = body.organizationId?.trim();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!organizationId) {
    return NextResponse.json(
      { error: "organizationId is required." },
      { status: 400 }
    );
  }

  try {
    const db = isServiceRoleConfigured()
      ? createAdminClient()
      : await createServerSupabase();

    if (!isServiceRoleConfigured()) {
      const { data: rpcData, error: rpcError } = await db.rpc(
        "claim_free_trial",
        { p_organization_id: organizationId }
      );

      if (rpcError) {
        return NextResponse.json(
          {
            error:
              "Free trial activation requires SUPABASE_SERVICE_ROLE_KEY or the claim_free_trial database migration.",
          },
          { status: 500 }
        );
      }

      const result = (rpcData ?? {}) as {
        ok?: boolean;
        code?: string;
        error?: string;
        alreadyActive?: boolean;
        alreadyClaimed?: boolean;
        trialStartedAt?: string;
        trialEndsAt?: string;
        daysRemaining?: number;
      };

      if (!result.ok) {
        const statusCode =
          result.code === "forbidden"
            ? 403
            : result.code === "not_found"
              ? 404
              : result.code === "expired"
                ? 402
                : 500;
        return NextResponse.json(
          { error: result.error || "Failed to claim trial." },
          { status: statusCode }
        );
      }

      return NextResponse.json(result);
    }

    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: sub, error: subFetchError } = await db
      .from("subscriptions")
      .select("id, status, trial_claimed, trial_ends_at")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (subFetchError) {
      return NextResponse.json(
        { error: subFetchError.message },
        { status: 500 }
      );
    }

    if (!sub) {
      return NextResponse.json(
        { error: "Subscription record not found." },
        { status: 404 }
      );
    }

    if (sub.status === "active" || sub.status === "complimentary") {
      return NextResponse.json({
        ok: true,
        alreadyActive: true,
      });
    }

    if (sub.trial_claimed) {
      const stillValid = new Date(sub.trial_ends_at).getTime() > Date.now();
      if (!stillValid) {
        return NextResponse.json(
          {
            error:
              "Your 45-day free trial has already been used and has ended. Please choose a plan to continue.",
          },
          { status: 402 }
        );
      }
      return NextResponse.json({
        ok: true,
        alreadyClaimed: true,
        trialEndsAt: sub.trial_ends_at,
      });
    }

    const now = new Date();
    const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 86_400_000);
    const nowIso = now.toISOString();
    const trialEndIso = trialEnd.toISOString();

    const admin = createAdminClient();

    const [subUpdate, trialUpdate, licenseUpdate] = await Promise.all([
      admin
        .from("subscriptions")
        .update({
          status: "trialing",
          trial_claimed: true,
          trial_started_at: nowIso,
          trial_ends_at: trialEndIso,
          current_period_start: nowIso,
          current_period_end: trialEndIso,
        })
        .eq("id", sub.id)
        .select("id")
        .maybeSingle(),
      admin
        .from("trials")
        .update({
          status: "active",
          started_at: nowIso,
          trial_ends_at: trialEndIso,
        })
        .eq("organization_id", organizationId),
      admin
        .from("licenses")
        .update({
          entitlement_type: "trial",
          status: "active",
          grace_period_days: 0,
          issued_at: nowIso,
          expires_at: trialEndIso,
        })
        .eq("organization_id", organizationId),
    ]);

    if (subUpdate.error || !subUpdate.data) {
      return NextResponse.json(
        {
          error:
            subUpdate.error?.message ||
            "Could not update subscription trial status.",
        },
        { status: 500 }
      );
    }

    if (trialUpdate.error) {
      return NextResponse.json(
        { error: trialUpdate.error.message },
        { status: 500 }
      );
    }

    if (licenseUpdate.error) {
      return NextResponse.json(
        { error: licenseUpdate.error.message },
        { status: 500 }
      );
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "billing.45day_trial_claimed",
      resourceType: "subscription",
      resourceId: sub.id,
      metadata: { trial_ends_at: trialEndIso },
      ipAddress: ip,
    });

    return NextResponse.json({
      ok: true,
      trialStartedAt: nowIso,
      trialEndsAt: trialEndIso,
      daysRemaining: TRIAL_DAYS,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to claim trial" },
      { status: 500 }
    );
  }
}
