import { NextResponse } from "next/server";
import { getConfiguredSigningKeys } from "@/lib/licensing";

/**
 * Public Ed25519 verification key endpoint consumed by the billing app so it
 * can verify signed license tokens locally during offline operation.
 * Private keys NEVER leave the server.
 */
export async function GET() {
  const { publicKeyPem, keyId } = getConfiguredSigningKeys();
  if (!publicKeyPem) {
    return NextResponse.json(
      {
        configured: false,
        keyId,
        error:
          "LICENSE_SIGNING_PUBLIC_KEY_PEM is not configured. Generate an Ed25519 keypair using `npm run licensing:keygen`.",
      },
      { status: 503 }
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
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}
