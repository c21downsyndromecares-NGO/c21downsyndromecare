// Form validation helpers shared by every public form. The message builders are pure; the DOM helpers run only on submit.
import { showSiteError } from "./site-error";
import { networkMessage } from "./action-result";

export type FieldIssue = { fieldId: string; title: string; message: string; actionHint: string };

export const invalidFieldClasses = ["border-red-700", "ring-2", "ring-red-700/40"];
export const fieldErrorClasses = "border-red-700! ring-2 ring-red-700/40";

export const emailLooksValid = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

export function validateDonationInput(input: { amountValid: boolean; amountMessage: string; email: string; turnstileToken: string; turnstileAvailable?: boolean }): FieldIssue | null {
  if (!input.amountValid) return { fieldId: "custom-amount", title: "Amount needed", message: input.amountMessage || "Please enter a donation amount.", actionHint: "Choose a suggested amount or type your own." };
  if (!input.email.trim()) return { fieldId: "donor-email", title: "Email required", message: "Please enter an email address so we can send your donation receipt.", actionHint: "Type your email in the highlighted field." };
  if (!emailLooksValid(input.email)) return { fieldId: "donor-email", title: "Check your email address", message: "That email address doesn’t look right. It should look like name@example.com.", actionHint: "Correct it in the highlighted field." };
  if (!input.turnstileToken) return { fieldId: "turnstile-field", title: "Spam check not finished", message: input.turnstileAvailable === false ? "The spam check is not available right now, so we can’t take a donation yet." : "Please wait for the spam-protection check to finish before continuing.", actionHint: input.turnstileAvailable === false ? "Reload the page or try again in a few minutes." : "It usually takes a few seconds. Reload the page if it doesn’t appear." };
  return null;
}

export type InvalidControl = { label: string; type: string; valueMissing: boolean; typeMismatch: boolean; tooShort?: boolean; patternMismatch?: boolean };

export function describeInvalidControl(control: InvalidControl): Pick<FieldIssue, "title" | "message" | "actionHint"> {
  const label = control.label.replace(/\*/g, "").replace(/\s*\(optional\)/i, "").trim() || "This field";
  if (control.type === "checkbox" && control.valueMissing) return { title: "Please confirm to continue", message: "Tick the agreement box so we can process your request.", actionHint: "Use the highlighted checkbox." };
  if (control.valueMissing) return { title: `${label} required`, message: `Please fill in “${label}” so we can continue.`, actionHint: "Complete the highlighted field." };
  if (control.typeMismatch && control.type === "email") return { title: "Check your email address", message: "That email address doesn’t look right. It should look like name@example.com.", actionHint: "Correct the highlighted field." };
  return { title: `Check “${label}”`, message: `The value entered for “${label}” isn’t valid.`, actionHint: "Correct the highlighted field." };
}

// Picks the banner wording for a failed submit so network, spam-check and server problems each say what to do next.
export function describeSubmitFailure(message: string): { title: string; actionHint: string } {
  if (message === networkMessage) return { title: "You appear to be offline", actionHint: "Check your internet connection, then press the button again. Nothing was sent." };
  if (/spam|turnstile|verification|challenge/i.test(message)) return { title: "Spam check needs attention", actionHint: "Wait for the check to finish or reload the page, then try again." };
  return { title: "We couldn’t complete that", actionHint: "Review your details and try again. If it keeps happening, contact the foundation." };
}

export function reportSubmitFailure(message: string, key: string, fieldId?: string): void {
  const { title, actionHint } = describeSubmitFailure(message);
  showSiteError({ title, message, actionHint, key, fieldId });
}

export const BANNER_BOTTOM_VAR = "--site-banner-bottom";

// Height of everything pinned to the top: the sticky header plus the error banner (which publishes its bottom edge as a CSS variable).
export function stickyTopOffset(): number {
  let offset = 0;
  for (const element of document.querySelectorAll<HTMLElement>("header, aside")) {
    if (getComputedStyle(element).position !== "sticky") continue;
    const rect = element.getBoundingClientRect();
    if (rect.height > 0 && rect.width >= window.innerWidth * 0.9 && rect.top <= 8) offset = Math.max(offset, rect.bottom);
  }
  const banner = Number.parseFloat(document.documentElement.style.getPropertyValue(BANNER_BOTTOM_VAR));
  return Math.max(offset, Number.isFinite(banner) ? banner : 0);
}

// Focuses immediately, then scrolls after the banner has laid out so the field lands below the header and banner (never under them).
export function focusField(target: string | HTMLElement | null, extraGap = 16): void {
  const element = typeof target === "string" ? document.getElementById(target) : target;
  if (!element) return;
  element.focus({ preventScroll: true });
  window.setTimeout(() => {
    // Scroll to the label so the question stays visible together with the field.
    const anchor = (element as HTMLInputElement).labels?.[0] ?? element;
    const top = anchor.getBoundingClientRect().top + window.scrollY - Math.max(128, stickyTopOffset()) - extraGap;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
  }, 60);
}

// Call from onSubmit of a noValidate form. Returns true when the form is valid; otherwise highlights and focuses the first problem and shows the banner.
export function handleInvalidForm(form: HTMLFormElement, key: string): boolean {
  const invalid = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(":is(input, textarea, select):invalid");
  if (!invalid) return true;
  const label = invalid.id ? form.querySelector("label[for=\"" + invalid.id + "\"]")?.textContent ?? invalid.closest("label")?.textContent ?? "" : invalid.closest("label")?.textContent ?? "";
  const fieldId = invalid.id || "";
  const issue = describeInvalidControl({ label, type: invalid.type, valueMissing: invalid.validity.valueMissing, typeMismatch: invalid.validity.typeMismatch });
  invalid.setAttribute("aria-invalid", "true");
  invalid.classList.add(...invalidFieldClasses);
  const clear = () => { invalid.removeAttribute("aria-invalid"); invalid.classList.remove(...invalidFieldClasses); };
  invalid.addEventListener("input", clear, { once: true });
  invalid.addEventListener("change", clear, { once: true });
  showSiteError({ ...issue, fieldId: fieldId || undefined, key });
  focusField(invalid);
  return false;
}
