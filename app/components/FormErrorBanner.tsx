"use client";

import { useEffect, useRef } from "react";
import { formStatusError } from "@/lib/ui-classes";
import { showSiteError } from "@/lib/site-error";

// Shown next to the control that failed; scrolls into view so mobile users see why nothing happened.
export function FormErrorBanner({ error, id }: { error?: string | null; id?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!error) return;
    ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    showSiteError({ title: "That wasn’t saved", message: error, actionHint: "Fix what the message describes, then try again.", key: "admin-form" });
  }, [error]);
  if (!error) return null;
  return <p ref={ref} id={id} className={formStatusError} data-inline-error>{error}</p>;
}
