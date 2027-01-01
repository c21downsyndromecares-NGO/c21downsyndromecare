// Shared Tailwind utilities for the admin MFA screens (touch targets are at least 44px tall).
export const mfaCard = "w-full rounded-xl border border-(--line) bg-(--surface) p-5 min-[768px]:p-6";
export const mfaInput = "min-h-12 w-full rounded-md border border-(--line) bg-(--surface) px-3 py-2.5 text-(--ink) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus) aria-[invalid=true]:border-red-700 [[data-theme=dark]_&]:border-slate-500";
export const mfaCode = `${mfaInput} text-center font-mono text-2xl tracking-[.4em]`;
export const mfaHint = "mt-1.5 mb-0 text-[.9rem] text-(--muted)";
export const mfaError = "mt-2 mb-0 text-[.9rem] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300";
export const mfaSteps = "m-0 flex list-none flex-col gap-5 p-0";
export const mfaStepNumber = "flex size-8 flex-none items-center justify-center rounded-full bg-(--button-blue) text-[.95rem] font-extrabold text-white";
export const mfaDivider = "my-5 flex items-center gap-3 text-[.85rem] font-bold text-(--muted) uppercase before:h-px before:flex-1 before:bg-(--line) after:h-px after:flex-1 after:bg-(--line)";
export const mfaQr = "mx-auto block size-[200px] max-w-full rounded-lg border-2 border-slate-900 bg-white p-2.5";
export const mfaSecret = "block w-full rounded-md border border-(--line) bg-(--surface-soft) px-3 py-3 font-mono text-[.95rem] tracking-wider text-(--ink) [overflow-wrap:anywhere]";
