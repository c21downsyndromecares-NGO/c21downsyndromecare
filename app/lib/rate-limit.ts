const buckets = new Map<string, { count: number; expiresAt: number }>();

export function clientAddress(headers: Headers): string {
  return headers.get("cf-connecting-ip")
    ?? headers.get("x-nf-client-connection-ip")
    ?? headers.get("x-real-ip")
    ?? "unknown";
}

export function allowRequest(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.expiresAt <= now) {
    buckets.set(key, { count: 1, expiresAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}
