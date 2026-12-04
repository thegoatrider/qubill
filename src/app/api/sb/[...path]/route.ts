import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_TOP_SEGMENTS = new Set(["auth", "rest"]);

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-profile",
  "apikey",
  "authorization",
  "content-profile",
  "content-type",
  "prefer",
  "range",
  "x-client-info",
  "x-supabase-api-version",
  "x-upsert",
];

const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "content-range",
  "location",
  "x-supabase-api-version",
  "x-sb-error-code",
];

async function proxyToSupabase(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(
    /\/$/,
    ""
  );
  if (!supabaseUrl) {
    return NextResponse.json(
      { error: "Supabase URL is not configured on the server." },
      { status: 503 }
    );
  }

  const { path } = await context.params;
  if (!path || path.length === 0 || !ALLOWED_TOP_SEGMENTS.has(path[0])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Prevent path traversal segments
  if (path.some((seg) => seg === ".." || seg === ".")) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${supabaseUrl}/${path.map(encodeURIComponent).join("/")}${incomingUrl.search}`;

  const outboundHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const val = request.headers.get(name);
    if (val) {
      outboundHeaders.set(name, val);
    }
  }

  if (!outboundHeaders.has("apikey") && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    outboundHeaders.set("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim());
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers: outboundHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      redirect: "manual",
    });

    const responseHeaders = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const val = upstream.headers.get(name);
      if (val) {
        responseHeaders.set(name, val);
      }
    }
    responseHeaders.set("cache-control", "no-store");

    const isNullBodyStatus =
      upstream.status === 204 ||
      upstream.status === 205 ||
      upstream.status === 304 ||
      method === "HEAD";

    if (isNullBodyStatus) {
      return new NextResponse(null, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }

    const responseBody = await upstream.arrayBuffer();
    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "upstream_unreachable",
        message:
          err instanceof Error
            ? `Unable to reach authentication service: ${err.message}`
            : "Unable to reach authentication service.",
      },
      { status: 502 }
    );
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyToSupabase(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyToSupabase(request, context);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyToSupabase(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyToSupabase(request, context);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyToSupabase(request, context);
}
