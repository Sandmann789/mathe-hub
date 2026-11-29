import crypto from "node:crypto";
import { Algorithm, hash, hashSync, verify } from "@node-rs/argon2";
import { env } from "../config/env.js";

const ARGON_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

const DUMMY_PASSWORD = "dummy-password-for-timing-check";
const DUMMY_HASH = hashSync(
  crypto
    .createHmac("sha256", env.PASSWORD_PEPPER)
    .update(DUMMY_PASSWORD, "utf8")
    .digest("hex"),
  ARGON_OPTIONS,
);

const REGISTRATION_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RESERVED_USERNAMES = new Set([
  "admin",
  "adm1n",
  "administrator",
  "root",
  "owner",
  "superuser",
]);

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function isReservedUsername(username: string): boolean {
  const normalized = normalizeUsername(username)
    .replaceAll("1", "i")
    .replaceAll("!", "i")
    .replaceAll("0", "o")
    .replaceAll("@", "a");

  return RESERVED_USERNAMES.has(normalized);
}

function pepperPassword(password: string): string {
  return crypto
    .createHmac("sha256", env.PASSWORD_PEPPER)
    .update(password, "utf8")
    .digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return hash(pepperPassword(password), ARGON_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return verify(passwordHash, pepperPassword(password), ARGON_OPTIONS);
}

export async function verifyPasswordWithDummyHash(password: string): Promise<void> {
  await verify(DUMMY_HASH, pepperPassword(password), ARGON_OPTIONS);
}

export function passwordNeedsRehash(passwordHash: string): boolean {
  return !passwordHash.includes("m=19456,t=2,p=1");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashValue(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function hashIp(ip: string): string {
  return crypto
    .createHmac("sha256", env.SESSION_SECRET)
    .update(ip, "utf8")
    .digest("hex");
}

function getEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(env.SESSION_SECRET, "utf8").digest();
}

export function sealText(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function openSealedText(value: string): string {
  const [ivBase64, tagBase64, dataBase64] = value.split(".");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivBase64, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagBase64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataBase64, "base64url")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function sanitizeUserAgent(userAgent: string | undefined): string | null {
  if (!userAgent) {
    return null;
  }

  return userAgent.slice(0, 255);
}

export function generateRegistrationKey(): string {
  const bytes = crypto.randomBytes(20);
  let result = "";

  for (let index = 0; index < bytes.length; index += 1) {
    result += REGISTRATION_ALPHABET[bytes[index] % REGISTRATION_ALPHABET.length];
    if ((index + 1) % 4 === 0 && index !== bytes.length - 1) {
      result += "-";
    }
  }

  return result;
}

export function generateBackupCodes(): string[] {
  return Array.from({ length: 8 }, () =>
    crypto.randomBytes(5).toString("hex").toUpperCase(),
  );
}

export const COMMON_PASSWORDS = new Set([
  "123456789",
  "1234567890",
  "password",
  "password123",
  "qwerty123",
  "letmein123",
  "adminadmin",
  "welcome123",
  "hallo1234",
  "iloveyou",
]);
