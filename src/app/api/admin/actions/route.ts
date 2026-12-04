import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  ensureAdminDemoEngineWorkspace,
  requirePlatformAdmin,
} from "@/lib/auth-server";
import { getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminActionPayload =
  | { action: "ensure_demo_engine" }
  | { action: "extend_trial"; organizationId: string; extraDays: number }
  | {
      action: "grant_complimentary";
      organizationId: string;
      months: number;
      reason: string;
    }
  | { action: "suspend_org"; organizationId: string }
  | { action: "reactivate_org"; organizationId: string }
  | { action: "revoke_device"; deviceId: string; organizationId: string }
  | {
      action: "update_plan";
      planId: string;
      monthly_price: number;
      quarterly_price: number;
      annual_price: number;
      max_outlets: number;
      max_devices: number;
    }
  | {
      action: "create_app_version";
      version: string;
      channel: "stable" | "beta";
      release_notes: string;
      changelog: string[];
    }
  | {
      action: "update_ticket_status";
      ticketId: string;
      status: "open" | "in_progress" | "resolved" | "closed";
    };

export async function POST(request: Request) {
  const adminCtx = await requirePlatformAdmin(request);
  if (!adminCtx) {
    return NextResponse.json(
      { error: "Platform administrator access required." },
      { status: 403 }
    );
  }

  let body: AdminActionPayload;
  try {
    body = (await request.json()) as AdminActionPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const ip = getClientIp(request);

  try {
    if (body.action === "ensure_demo_engine") {
      const result = await ensureAdminDemoEngineWorkspace(adminCtx.user, request);
      await recordAuditLog({
        actorUserId: adminCtx.user.id,
        organizationId: result.organizationId,
        action: "admin.demo_engine_configured",
        resourceType: "organization",
        resourceId: result.organizationId,
        metadata: { expires_at: result.expiresAt },
        ipAddress: ip,
      });
      return NextResponse.json({
        ok: true,
        organizationId: result.organizationId,
        expiresAt: result.expiresAt,
      });
    }

    const admin = createAdminClient();

    switch (body.action) {
      case "extend_trial": {
        const extraDays = Math.min(365, Math.max(1, Math.round(body.extraDays)));
        const { data: sub } = await admin
          .from("subscriptions")
          .select("id, trial_ends_at")
          .eq("organization_id", body.organizationId)
          .single();

        if (!sub) {
          return NextResponse.json(
            { error: "Subscription not found" },
            { status: 404 }
          );
        }

        const base = new Date(
          Math.max(Date.now(), new Date(sub.trial_ends_at).getTime())
        );
        const newEnd = new Date(base.getTime() + extraDays * 86400000);

        await Promise.all([
          admin
            .from("subscriptions")
            .update({
              status: "trialing",
              trial_ends_at: newEnd.toISOString(),
              current_period_end: newEnd.toISOString(),
            })
            .eq("id", sub.id),
          admin
            .from("trials")
            .update({
              status: "active",
              trial_ends_at: newEnd.toISOString(),
            })
            .eq("organization_id", body.organizationId),
          admin
            .from("licenses")
            .update({
              status: "active",
              expires_at: newEnd.toISOString(),
            })
            .eq("organization_id", body.organizationId),
        ]);

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          organizationId: body.organizationId,
          action: "admin.trial_extended",
          resourceType: "subscription",
          resourceId: sub.id,
          metadata: { extraDays, new_trial_ends_at: newEnd.toISOString() },
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true, trialEndsAt: newEnd.toISOString() });
      }

      case "grant_complimentary": {
        const months = Math.min(36, Math.max(1, Math.round(body.months)));
        const end = new Date();
        end.setUTCMonth(end.getUTCMonth() + months);

        await Promise.all([
          admin
            .from("subscriptions")
            .update({
              status: "complimentary",
              current_period_start: new Date().toISOString(),
              current_period_end: end.toISOString(),
              complimentary_reason: body.reason?.trim() || "Admin grant",
            })
            .eq("organization_id", body.organizationId),
          admin
            .from("licenses")
            .update({
              entitlement_type: "complimentary",
              status: "active",
              expires_at: end.toISOString(),
            })
            .eq("organization_id", body.organizationId),
        ]);

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          organizationId: body.organizationId,
          action: "admin.complimentary_granted",
          resourceType: "subscription",
          resourceId: body.organizationId,
          metadata: { months, reason: body.reason },
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true, expiresAt: end.toISOString() });
      }

      case "suspend_org": {
        await Promise.all([
          admin
            .from("organizations")
            .update({ status: "suspended" })
            .eq("id", body.organizationId),
          admin
            .from("licenses")
            .update({ status: "revoked" })
            .eq("organization_id", body.organizationId),
        ]);

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          organizationId: body.organizationId,
          action: "admin.organization_suspended",
          resourceType: "organization",
          resourceId: body.organizationId,
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true });
      }

      case "reactivate_org": {
        await Promise.all([
          admin
            .from("organizations")
            .update({ status: "active" })
            .eq("id", body.organizationId),
          admin
            .from("licenses")
            .update({ status: "active" })
            .eq("organization_id", body.organizationId),
        ]);

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          organizationId: body.organizationId,
          action: "admin.organization_reactivated",
          resourceType: "organization",
          resourceId: body.organizationId,
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true });
      }

      case "revoke_device": {
        const nowIso = new Date().toISOString();
        await Promise.all([
          admin
            .from("devices")
            .update({
              status: "revoked",
              revoked_at: nowIso,
              revoked_by: adminCtx.user.id,
            })
            .eq("id", body.deviceId),
          admin
            .from("license_activations")
            .update({ status: "revoked", revoked_at: nowIso })
            .eq("device_id", body.deviceId),
        ]);

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          organizationId: body.organizationId,
          action: "admin.device_revoked",
          resourceType: "device",
          resourceId: body.deviceId,
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true });
      }

      case "update_plan": {
        const { error } = await admin
          .from("plans")
          .update({
            monthly_price: Math.max(0, Math.round(body.monthly_price)),
            quarterly_price: Math.max(0, Math.round(body.quarterly_price)),
            annual_price: Math.max(0, Math.round(body.annual_price)),
            max_outlets: Math.max(1, Math.round(body.max_outlets)),
            max_devices: Math.max(1, Math.round(body.max_devices)),
          })
          .eq("id", body.planId);

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          action: "admin.plan_updated",
          resourceType: "plan",
          resourceId: body.planId,
          metadata: {
            monthly_price: body.monthly_price,
            quarterly_price: body.quarterly_price,
            annual_price: body.annual_price,
          },
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true });
      }

      case "create_app_version": {
        await admin
          .from("app_versions")
          .update({ is_current: false })
          .eq("channel", body.channel);

        const { data: ver, error } = await admin
          .from("app_versions")
          .insert({
            version: body.version.trim(),
            channel: body.channel,
            platform: "pwa",
            release_notes: body.release_notes.trim(),
            changelog: body.changelog.filter(Boolean),
            is_current: true,
          })
          .select("id")
          .single();

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          action: "admin.app_version_published",
          resourceType: "app_version",
          resourceId: ver.id,
          metadata: { version: body.version, channel: body.channel },
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true, id: ver.id });
      }

      case "update_ticket_status": {
        const { error } = await admin
          .from("support_tickets")
          .update({ status: body.status })
          .eq("id", body.ticketId);

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        await recordAuditLog({
          actorUserId: adminCtx.user.id,
          action: "admin.ticket_status_updated",
          resourceType: "support_ticket",
          resourceId: body.ticketId,
          metadata: { status: body.status },
          ipAddress: ip,
        });

        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json(
          { error: "Unsupported admin action" },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Admin action failed" },
      { status: 500 }
    );
  }
}
