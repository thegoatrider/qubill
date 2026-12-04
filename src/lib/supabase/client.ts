import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export function createClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables."
    );
  }

  const normalizedUrl = url.replace(/\/$/, "");

  // Route browser Auth/REST requests through our same-origin `/api/sb/*` proxy
  // so networks/ISPs that block `*.supabase.co` DNS still sign in reliably,
  // while keeping `@supabase/ssr` cookie names identical to the server client.
  const proxyFetch: typeof fetch = (input, init) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (rawUrl.startsWith(`${normalizedUrl}/`) || rawUrl === normalizedUrl) {
      const suffix = rawUrl.slice(normalizedUrl.length);
      const proxiedUrl = `/api/sb${suffix}`;
      if (input instanceof Request) {
        return fetch(new Request(proxiedUrl, input), init);
      }
      return fetch(proxiedUrl, init);
    }

    return fetch(input, init);
  };

  return createBrowserClient(normalizedUrl, anonKey, {
    global: { fetch: proxyFetch },
  });
}
