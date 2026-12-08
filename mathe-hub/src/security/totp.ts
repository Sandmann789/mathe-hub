import { authenticator } from "otplib";
import { hashValue } from "./crypto.js";

authenticator.options = {
  window: 1,
  step: 30,
};

export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

export function buildTotpUri(secret: string, username: string): string {
  return authenticator.keyuri(username, "Mathe Hub", secret);
}

export async function buildTotpQrDataUrl(secret: string, username: string): Promise<string> {
  // Erst bei Bedarf laden (nur Admin-Setup/2FA) – hält den Kaltstart klein.
  const { default: QRCode } = await import("qrcode");
  return QRCode.toDataURL(buildTotpUri(secret, username), {
    errorCorrectionLevel: "M",
    margin: 1,
    scale: 6,
  });
}

export function verifyTotpToken(secret: string, token: string): boolean {
  return authenticator.check(token, secret);
}

export function hashBackupCode(code: string): string {
  return hashValue(code.trim().toUpperCase());
}
