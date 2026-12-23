"use client";

import { useEffect, useRef } from "react";
import { formStatusError } from "@/lib/ui-classes";

// Shown next to the control that failed; scrolls into view so mobile users see why nothing happened.
export function FormErrorBanner({ error, id }: { error?: string | null; id?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [error]);
  if (!error) return null;
  return <p ref={ref} id={id} className={formStatusError} role="alert" aria-live="assertive">{error}</p>;
}
