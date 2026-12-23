"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { expireAdminSession } from "./actions";
import { ADMIN_IDLE_LIMIT_MS, ADMIN_IDLE_WARNING_MS } from "@/lib/admin-session-policy";
import { buttonClass } from "@/lib/button-classes";

const PING_INTERVAL_MS = 60_000;
const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

// Signs the admin out after a period of inactivity and remembers the current screen for the next sign-in.
export function AdminIdleGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = `${pathname}${search ? `?${search}` : ""}`;
  const currentRef = useRef(current);
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const expiring = useRef(false);
  const [warning, setWarning] = useState(false);

  const ping = useCallback(async () => {
    lastPing.current = Date.now();
    try {
      const response = await fetch("/api/admin/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: currentRef.current }) });
      if (response.status === 401) router.replace("/admin");
    } catch {
      // A failed heartbeat is retried on the next activity.
    }
  }, [router]);

  const expire = useCallback(async () => {
    if (expiring.current) return;
    expiring.current = true;
    try { await expireAdminSession(currentRef.current); } finally { router.replace("/admin?expired=1"); router.refresh(); }
  }, [router]);

  useEffect(() => { if (!lastActivity.current) lastActivity.current = Date.now(); currentRef.current = current; lastPing.current = 0; void ping(); }, [current, ping]);

  useEffect(() => {
    const onActivity = () => {
      if (expiring.current || Date.now() - lastActivity.current >= ADMIN_IDLE_LIMIT_MS) return;
      lastActivity.current = Date.now();
      setWarning(false);
      if (Date.now() - lastPing.current >= PING_INTERVAL_MS) void ping();
    };
    const check = () => {
      const idle = Date.now() - lastActivity.current;
      if (idle >= ADMIN_IDLE_LIMIT_MS) void expire();
      else setWarning(idle >= ADMIN_IDLE_LIMIT_MS - ADMIN_IDLE_WARNING_MS);
    };
    events.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 15_000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, onActivity));
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [ping, expire]);

  if (!warning) return null;
  return <div role="alertdialog" aria-live="assertive" aria-label="Session about to expire" className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-lg border border-(--line) bg-white p-4 text-(--ink) shadow-lg">
    <p className="m-0 flex-1">You will be signed out soon because of inactivity.</p>
    <button type="button" className={buttonClass("primary", { small: true })} onClick={() => { lastActivity.current = Date.now(); setWarning(false); void ping(); }}>Stay signed in</button>
  </div>;
}
