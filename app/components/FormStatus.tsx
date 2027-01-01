import { formStatus, formStatusError } from "@/lib/ui-classes";

export type FormStatusState = { text: string; failed: boolean };
export const emptyStatus: FormStatusState = { text: "", failed: false };

// Failures are announced assertively by the sitewide error banner, so the persistent inline copy is polite to avoid a double announcement.
export function FormStatus({ status, className }: { status: FormStatusState; className?: string }) {
  if (status.failed && status.text) return <p className={className ?? formStatusError} role="status" aria-live="polite">{status.text}</p>;
  return <p className={className ?? formStatus} role="status" aria-live="polite">{status.text}</p>;
}
