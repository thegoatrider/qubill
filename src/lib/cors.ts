import { getAppConfig } from "./config";

function resolveSubscriptionCorsOrigin(
  originHeader: string | null,
  allowedOrigins: string[]
): string {
  const origin = originHeader?.replace(/\/$/, "") ?? "";
  if (
    origin &&
    (allowedOrigins.includes(origin) ||
      origin === "https://localhost" ||
      origin === "capacitor://localhost")
  ) {
    return origin;
  }
  return allowedOrigins[0] || "https://qubilling.vercel.app";
}

const DEFAULT_QUBILLING_ORIGINS = [
  "https://qubilling.vercel.app",
  "https://qubilling-aadis-projects-bdb5c6e9.vercel.app",
  "https://qubilling-git-main-aadis-projects-bdb5c6e9.vercel.app",
  "http://localhost:5173",
];

export function getAllowedBillingOrigins(): string[] {
  const { billingAppUrl, siteUrl } = getAppConfig();
  const extra = (process.env.BILLING_APP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);

  return Array.from(
    new Set([billingAppUrl, siteUrl, ...DEFAULT_QUBILLING_ORIGINS, ...extra])
  );
}

export function buildBillingCorsHeaders(
  request: Request,
  methods: string = "GET, POST, OPTIONS"
): Record<string, string> {
  const origin = request.headers.get("origin")?.replace(/\/$/, "") ?? "";
  const allowed = getAllowedBillingOrigins();
  const allowOrigin = allowed.includes(origin)
    ? origin
    : getAppConfig().billingAppUrl;

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function buildSubscriptionCorsHeaders(
  request: Request,
  methods: string = "GET, OPTIONS"
): Record<string, string> {
  const allowOrigin = resolveSubscriptionCorsOrigin(
    request.headers.get("origin"),
    getAllowedBillingOrigins()
  );

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
