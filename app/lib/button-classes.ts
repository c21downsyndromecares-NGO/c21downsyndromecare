// Shared button primitives expressed as Tailwind utilities (see .github/copilot-instructions.md).
const base = "inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-transparent px-[18px] py-2.5 text-center font-[750] leading-[1.2] no-underline transition-[transform,background-color] duration-150 hover:-translate-y-px hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--focus) disabled:translate-y-0 disabled:cursor-wait disabled:opacity-65";

const variants = {
  primary: "bg-(--button-blue) text-white hover:bg-(--blue-hover) hover:text-white",
  gold: "bg-(--c21-gold) text-[#161b20] hover:bg-(--gold-hover) hover:text-[#161b20]",
  outline: "border-(--link-color) bg-transparent text-(--link-color)",
  plain: "",
} as const;

export type ButtonVariant = keyof typeof variants;

export function buttonClass(variant: ButtonVariant = "plain", options: { small?: boolean; extra?: string } = {}) {
  return [base, variants[variant], options.small ? "min-h-10! px-4! py-2!" : "", options.extra ?? ""].filter(Boolean).join(" ");
}

export const buttonRowClass = "mt-[26px] flex flex-wrap gap-3 max-[380px]:*:w-full";
