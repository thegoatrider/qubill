import crypto from "node:crypto";

const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const privatePem = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString()
  .replace(/\n/g, "\\n");
const publicPem = publicKey
  .export({ type: "spki", format: "pem" })
  .toString()
  .replace(/\n/g, "\\n");

console.log("# Add these to Vercel / .env.local (NEVER commit the private key):");
console.log(`LICENSE_SIGNING_KEY_ID="v1"`);
console.log(`LICENSE_SIGNING_PRIVATE_KEY_PEM="${privatePem}"`);
console.log(`LICENSE_SIGNING_PUBLIC_KEY_PEM="${publicPem}"`);
