import { createHmac } from "node:crypto";
import { safeEquals } from "./security";

const lifetimeMs = 90 * 24 * 60 * 60 * 1000;
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(`c21-manage:${payload}`).digest("base64url");

// A signed, expiring capability that lets a monthly donor reach Paystack's subscription
// management page without a C21 account. It names only the donation reference.
export function createManageToken(reference: string, secret: string, now = Date.now()): string {
  const payload = `${reference}.${Math.floor((now + lifetimeMs) / 1000)}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function readManageToken(token: string, secret: string, now = Date.now()): string | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !/^c21_[a-f0-9]{32}$/.test(parts[0]) || !/^\d{1,12}$/.test(parts[1])) return null;
  if (!safeEquals(parts[2], sign(`${parts[0]}.${parts[1]}`, secret))) return null;
  return Number(parts[1]) * 1000 > now ? parts[0] : null;
}
