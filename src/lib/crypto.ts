import { createCipheriv, createDecipheriv, createHmac, createHash, randomBytes, timingSafeEqual } from "crypto";

function keyBytes(name: string): Buffer {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  const buf = Buffer.from(value, "base64");
  if (buf.length !== 32) {
    throw new Error(`${name} must be 32 bytes encoded as base64`);
  }
  return buf;
}

export function normalizeSaId(value: string): string {
  return value.replace(/\s+/g, "");
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes("ID_ENCRYPTION_KEY"), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(payload: string): string {
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", keyBytes("ID_ENCRYPTION_KEY"), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function lookupHash(practiceId: string, value: string): string {
  return createHmac("sha256", keyBytes("ID_LOOKUP_KEY")).update(`${practiceId}:${value}`).digest("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export function validateSaId(raw: string, dateOfBirth: string): { ok: true; value: string } | { ok: false; reason: "invalid" | "dob" } {
  const value = normalizeSaId(raw);
  if (!/^\d{13}$/.test(value) || !luhnValid(value)) return { ok: false, reason: "invalid" };
  const yy = Number(value.slice(0, 2));
  const mm = Number(value.slice(2, 4));
  const dd = Number(value.slice(4, 6));
  const citizenship = value[10];
  if (citizenship !== "0" && citizenship !== "1") return { ok: false, reason: "invalid" };
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return { ok: false, reason: "invalid" };
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  if (!year || month !== mm || day !== dd) return { ok: false, reason: "dob" };
  const century = year >= 2000 ? year - 2000 : year - 1900;
  if (century !== yy) return { ok: false, reason: "dob" };
  return { ok: true, value };
}
