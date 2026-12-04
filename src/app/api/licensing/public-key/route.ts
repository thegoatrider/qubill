import { NextResponse } from "next/server";
import { buildBillingCorsHeaders } from "@/lib/cors";
import { getConfiguredSigningKeys } from "@/lib/licensing";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildBillingCorsHeaders(request, "GET, OPTIONS"),
  });
}

/**
 * Public Ed25519 verification key endpoint consumed by `qubilling` so it
 * can verify signed license tokens locally during offline operation.
 * Private keys NEVER leave the server.
 */
export async function GET(request: Request) {
  const cors = buildBillingCorsHeaders(request, "GET, OPTIONS");
  const { publicKeyPem, keyId } = getConfiguredSigningKeys();
  if (!publicKeyPem) {
    return NextResponse.json(
      {
        configured: false,
        keyId,
        error:
          "LICENSE_SIGNING_PUBLIC_KEY_PEM is not configured. Generate an Ed25519 keypair using `npm run licensing:keygen`.",
      },
      { status: 503, headers: cors }
    );
  }

  return NextResponse.json(
    {
      configured: true,
      algorithm: "Ed25519",
      keyId,
      publicKeyPem,
    },
    {
      headers: {
        ...cors,
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}
