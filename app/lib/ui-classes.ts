// Typography, form, donate and newsletter classes as Tailwind utilities (see .github/copilot-instructions.md).
export const eyebrow = "mb-2 text-[.8rem] font-extrabold tracking-[.12em] text-(--c21-blue) uppercase";
export const lead = "max-w-[600px] text-(--muted) text-[length:clamp(1.1rem,2vw,1.28rem)]";

export const formCard = "rounded-xl border border-(--line) bg-(--surface) p-6 [&_label]:mt-4 [&_label]:mb-1.5 [&_label]:block [&_label]:font-bold";
export const formIntro = "text-[.9rem] text-(--muted)";
export const formStatus = "mt-3 mb-0 min-h-6 text-[.9rem] text-(--muted)";
export const formStatusError = "mt-3 mb-0 min-h-6 text-[.9rem] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300";
export const checkboxRow = "flex! flex-wrap items-center gap-2 font-medium! [&_input]:mt-0 [&_input]:min-h-5 [&_input]:w-5 [&_input]:flex-none";
export const formLayout = "mt-8 grid grid-cols-1 items-start gap-6 min-[768px]:mt-[50px] min-[768px]:grid-cols-[.7fr_1.3fr] min-[768px]:gap-[46px] [&>div:first-child_p]:text-(--muted)";

export const donate = {
  layout: "grid grid-cols-1 items-start gap-6 min-[768px]:grid-cols-[.75fr_1.25fr] min-[768px]:gap-9",
  aside: "rounded-xl bg-(--blue-tint) p-6 [&_p]:text-(--muted) [&_p:last-child]:mb-0",
  form: "rounded-xl border border-(--line) bg-(--surface) p-6 [&_label]:mt-4 [&_label]:mb-1.5 [&_label]:block [&_label]:font-bold [&_fieldset]:m-0 [&_fieldset]:mb-5 [&_fieldset]:border-0 [&_fieldset]:p-0 [&_legend]:mb-2.5 [&_legend]:font-[750]",
  grid: "grid grid-cols-2 gap-2.5",
  choice: "min-h-[46px] cursor-pointer rounded-lg border border-(--line) bg-(--surface) p-2 font-[750] aria-pressed:border-(--c21-blue) aria-pressed:bg-(--blue-soft) aria-pressed:text-(--ink) aria-pressed:shadow-[inset_0_0_0_1px_var(--c21-blue)]",
  summary: "mt-6 mb-4 flex flex-col gap-1 rounded-lg bg-(--surface-soft) p-[18px] [&_span]:text-[.9rem] [&_span]:text-(--muted) [&_strong]:text-[1.25rem] [&_strong]:wrap-anywhere [&_small]:mt-1 [&_small]:text-(--muted)",
};

export const newsletter = {
  form: "grid w-full gap-2 [&>label:first-child]:text-[.9rem] [&>label:first-child]:font-bold [&_input[type=email]]:min-h-11",
  consent: "flex min-h-11 items-start gap-2 text-[.84rem] [&_input]:mt-1 [&_input]:min-h-5 [&_input]:w-5 [&_input]:flex-none",
  status: "m-0 min-h-[1.6em] text-[.86rem] text-[#e0e5ea] [overflow-wrap:anywhere]",
  honeypot: "absolute -left-[10000px] h-px w-px overflow-hidden",
};

export const programDetail = {
  layout: "grid grid-cols-1 gap-6 min-[768px]:grid-cols-2 min-[768px]:gap-9 [&_p]:text-(--muted) [&>section:first-child]:py-2.5",
  steps: "pl-[22px] [&_li]:mb-2.5",
};
