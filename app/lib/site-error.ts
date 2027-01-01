// Pure state for the sitewide error banner (no DOM or React), so the queue and timer maths can be unit tested.
export const DEFAULT_ERROR_DURATION_MS = 8000;
const MIN_DURATION_MS = 2000;
const MAX_DURATION_MS = 60_000;
const MAX_QUEUED = 3;
export const SITE_ERROR_EVENT = "c21:site-error";

export type SiteErrorInput = {
  title: string;
  message: string;
  actionHint?: string;
  // id of the form control the "Jump to field" button focuses
  fieldId?: string;
  durationMs?: number;
  // Errors sharing a key replace each other instead of piling up (e.g. repeated submits of one form).
  key?: string;
};
export type SiteError = { id: number; key: string; title: string; message: string; actionHint: string; fieldId: string | null; durationMs: number };
export type SiteErrorState = { current: SiteError | null; queue: SiteError[] };
export type SiteErrorAction = { type: "show"; error: SiteError } | { type: "dismiss"; id?: number } | { type: "clear" };

export const emptySiteErrorState: SiteErrorState = { current: null, queue: [] };

export function normalizeSiteError(input: SiteErrorInput, id: number): SiteError | null {
  const title = input.title.trim().slice(0, 120);
  const message = input.message.trim().slice(0, 400);
  if (!title || !message) return null;
  const requested = Number.isFinite(input.durationMs) ? input.durationMs! : DEFAULT_ERROR_DURATION_MS;
  return {
    id, title, message,
    key: input.key?.trim() || `${title}|${message}`,
    actionHint: input.actionHint?.trim().slice(0, 300) ?? "",
    fieldId: input.fieldId?.trim() || null,
    durationMs: Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, requested)),
  };
}

export function siteErrorReducer(state: SiteErrorState, action: SiteErrorAction): SiteErrorState {
  if (action.type === "clear") return emptySiteErrorState;
  if (action.type === "dismiss") {
    if (!state.current || (action.id !== undefined && action.id !== state.current.id)) return state;
    const [next = null, ...rest] = state.queue;
    return { current: next, queue: rest };
  }
  const { error } = action;
  if (!state.current) return { current: error, queue: [] };
  // A new id restarts the countdown for the error the user is already looking at.
  if (state.current.key === error.key) return { ...state, current: error };
  if (state.queue.some((queued) => queued.key === error.key)) return { ...state, queue: state.queue.map((queued) => queued.key === error.key ? error : queued) };
  return { ...state, queue: [...state.queue, error].slice(-MAX_QUEUED) };
}

// Remaining display time after a pause or resume, never negative.
export const remainingMs = (remaining: number, runningSince: number | null, now: number) => Math.max(0, remaining - (runningSince === null ? 0 : now - runningSince));

// Global helper usable from any client code; the provider in the root layout listens for the event.
export function showSiteError(input: SiteErrorInput): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<SiteErrorInput>(SITE_ERROR_EVENT, { detail: input }));
}
