"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useSyncExternalStore } from "react";

export function createMfaBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key);
}

const subscribe = () => () => undefined;

// Feature detection for fingerprint / passkey prompts; false during server rendering.
export function usePasskeySupport(): boolean {
  return useSyncExternalStore(subscribe, () => typeof window !== "undefined" && "PublicKeyCredential" in window && Boolean(window.isSecureContext), () => false);
}
