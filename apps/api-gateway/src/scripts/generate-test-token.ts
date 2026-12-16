import { readFile } from "node:fs/promises";
import { SignJWT, importPKCS8 } from "jose";

const privateKeyPem = await readFile(
  new URL("../../../../jwt-private.pem", import.meta.url),
  "utf8"
);

const privateKey = await importPKCS8(privateKeyPem, "RS256");

const token = await new SignJWT({
  tenantId: "tenant-456",
  roles: ["merchant"]
})
  .setProtectedHeader({ alg: "RS256" })
  .setSubject("user-123")
  .setIssuer("flagship-local-auth")
  .setAudience("flagship-api")
  .setIssuedAt()
  .setExpirationTime("15m")
  .sign(privateKey);

console.log(token);