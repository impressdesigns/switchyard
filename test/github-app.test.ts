import { expect, test } from "vitest";
import { createAppJwt } from "../src/github/app";
import { der, pair } from "./support";

test("a private key in the format GitHub downloads signs a token", async () => {
  // Strip the PKCS#8 envelope to get the PKCS#1 key inside it.
  const pkcs1 = der.slice(26);
  const rsaPem = `-----BEGIN RSA PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs1))}\n-----END RSA PRIVATE KEY-----`;
  const jwt = await createAppJwt({ appId: "1", installationId: "2", privateKey: rsaPem });

  const [header, payload, signature] = jwt.split(".") as [string, string, string];
  const bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
  expect(
    await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      pair.publicKey,
      bytes,
      new TextEncoder().encode(`${header}.${payload}`),
    ),
  ).toBe(true);
});
