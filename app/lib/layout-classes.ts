// Section, hero and CMS layout classes as Tailwind utilities (see .github/copilot-instructions.md).
export const section = "mx-auto w-[calc(100%-32px)] py-14 min-[768px]:w-[min(100%-48px,var(--content-width))] min-[768px]:py-[82px]";
export const sectionEvents = `${section} min-[768px]:pt-[50px]`;
const headingChildren = "[&_h2]:mb-3 [&_p:last-child]:mb-0 [&_p:last-child]:text-(--muted)";
export const sectionHeading = `mx-auto mb-8 max-w-[660px] text-center ${headingChildren}`;
export const sectionHeadingRow = `mb-8 flex items-end justify-between text-left max-[768px]:flex-col max-[768px]:items-start max-[768px]:gap-2.5 [&>div]:max-w-[640px] [&>a]:mb-[7px] ${headingChildren}`;
export const sectionFaq = "grid grid-cols-1 gap-[18px] min-[768px]:grid-cols-[.8fr_1.2fr] min-[768px]:gap-[60px]";

export const hero = {
  section: "mx-auto mt-2 grid w-[calc(100%-32px)] grid-cols-1 items-center gap-2.5 min-[768px]:mt-6 min-[768px]:min-h-[460px] min-[768px]:w-[min(100%-48px,var(--content-width))] min-[768px]:grid-cols-[55fr_45fr] min-[768px]:gap-8 min-[1024px]:min-h-[540px] min-[1440px]:min-h-[600px]",
  copy: "pt-6 pb-3.5 min-[768px]:pt-[34px] min-[768px]:pb-[50px]",
  title: "mt-3 mb-5 max-w-[620px] text-(--ink) text-[length:clamp(2.4rem,12vw,3.65rem)] max-[381px]:text-[length:2.4rem] min-[768px]:text-[length:clamp(2.25rem,5vw,4.35rem)]",
  note: "mt-5 mb-0 text-[.9rem] text-(--muted)",
  art: "relative grid min-h-[280px] place-items-center overflow-hidden rounded-2xl bg-(--c21-blue) before:absolute before:size-[260px] before:rounded-full before:border before:border-white/[.33] before:content-[''] after:absolute after:size-[360px] after:rounded-full after:border after:border-white/[.33] after:content-[''] min-[768px]:min-h-[340px] min-[768px]:rounded-3xl min-[768px]:before:size-[380px] min-[768px]:after:size-[500px] min-[1024px]:min-h-[400px]",
  circle: "z-10 flex size-[188px] flex-col items-center justify-center gap-2.5 rounded-full bg-(--c21-gold) text-center text-(--ink) min-[768px]:size-[230px] min-[1024px]:size-[265px]",
  circleTitle: "text-[2.7rem] font-black tracking-[-.09em] min-[768px]:text-[3.6rem]",
  circleText: "text-base font-[750] leading-[1.35]",
  caption: "absolute bottom-[18px] left-[22px] text-[.78rem] text-white min-[768px]:text-[.9rem]",
  subline: "min-h-[3.2em]",
};

export const cms = {
  section: "mx-auto my-8 max-w-[820px] [&_p]:whitespace-pre-wrap",
  hero: "mx-auto my-8 grid max-w-(--content-width) grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] items-center gap-6 px-4",
  galleryGrid: "grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-4",
  figure: "relative m-0 w-full overflow-hidden rounded-[10px]",
  figcaption: "absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-[.9rem] text-white",
  navPreview: "flex flex-wrap items-center gap-x-[18px] gap-y-2 border-b-[3px] border-(--c21-gold) px-3.5 py-2.5",
  navLink: "font-semibold text-(--c21-blue)",
  navCta: "ml-auto rounded-full bg-(--c21-blue) px-3.5 py-1.5 text-white",
  footerPreview: "rounded-lg bg-(--surface-soft) p-3.5",
  footerColumns: "grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-5 gap-y-3",
  footerColumn: "flex flex-col gap-1",
  footerHeading: "mt-0 mb-1 text-base",
};

export const sectionEditor = {
  card: "[&_textarea]:w-full [&_textarea]:max-w-full [&_select]:w-full [&_select]:max-w-full [&_input:not([type=hidden])]:w-full [&_input:not([type=hidden])]:max-w-full",
  routeNav: "my-4 flex flex-wrap gap-x-3.5 gap-y-2",
  preview: "mt-4 border-t border-(--line) pt-3",
  previewControls: "mt-2 flex flex-wrap items-center gap-2",
  previewFrame: "mt-2 overflow-x-auto rounded-lg border border-dashed border-(--line) p-3 [&>div]:mx-auto",
  previewPage: "rounded-lg bg-(--surface) p-4 text-(--ink)",
  actionBar: "sticky bottom-0 z-[5] -mx-1 mt-3.5 flex flex-wrap items-center gap-2 border-t border-(--line) bg-(--surface) pt-2.5 pr-1 pb-[max(0.625rem,env(safe-area-inset-bottom))] pl-1",
};
