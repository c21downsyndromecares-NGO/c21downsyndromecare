import { formStatus, formStatusError } from "@/lib/ui-classes";

export type FormStatusState = { text: string; failed: boolean };
export const emptyStatus: FormStatusState = { text: "", failed: false };

// Errors use role="alert" so they are announced immediately; success messages stay polite.
export function FormStatus({ status, className }: { status: FormStatusState; className?: string }) {
  if (status.failed && status.text) return <p className={className ?? formStatusError} role="alert" aria-live="assertive">{status.text}</p>;
  return <p className={className ?? formStatus} role="status" aria-live="polite">{status.text}</p>;
}
