// Public page, card and overlay classes as Tailwind utilities (see .github/copilot-instructions.md).
const contentWidthMobile = "w-[calc(100%-32px)] min-[768px]:w-[min(100%-40px,var(--content-width))]";

export const searchPanel = `mx-auto -mt-0.5 mb-3.5 flex flex-wrap items-center gap-3 rounded-[10px] border border-(--line) bg-(--surface) p-3 min-[768px]:flex-nowrap ${contentWidthMobile} [&_label]:font-bold [&_input]:min-w-40 [&_input]:flex-1`;
export const breadcrumb = `mx-auto pt-2 pb-[11px] text-[.82rem] ${contentWidthMobile} [&_ol]:m-0 [&_ol]:flex [&_ol]:list-none [&_ol]:gap-[9px] [&_ol]:p-0 [&_ol]:capitalize [&_li+li]:before:mr-[9px] [&_li+li]:before:text-(--muted) [&_li+li]:before:content-['/'] [&_li[aria-current=page]]:text-(--muted)`;
export const privacySettingsTrigger = "inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 text-inherit underline underline-offset-[3px]";

export const cardGrid = "grid grid-cols-1 gap-3 min-[768px]:grid-cols-3 min-[768px]:gap-[18px]";
export const infoGrid = "grid grid-cols-1 gap-3 min-[768px]:grid-cols-2 min-[768px]:gap-[18px]";
const cardBase = "rounded-xl border border-(--line) bg-(--surface) p-5 min-[768px]:p-6 [&_p]:text-(--muted)";
export const contentCard = `${cardBase} min-h-0 min-[768px]:min-h-[230px] [&_h2]:mb-2.5 [&_h3]:mb-2.5 [&_p]:min-h-0 min-[768px]:[&_p]:min-h-[50px]`;
export const eventCard = "flex items-start gap-[18px] min-[768px]:[&_p]:min-h-0!";
export const infoCard = `${cardBase} min-h-0! [&_h2]:text-[1.35rem] [&_p:last-child]:mb-0`;
export const focusCard = `${cardBase} relative min-h-0 pt-[58px]! min-[768px]:min-h-[230px]`;
export const focusNumber = "absolute top-[18px] left-6 font-extrabold text-(--c21-blue)";
export const textLink = "inline-flex items-center gap-[7px] font-[750]";
export const cardIcon = "mb-4 grid h-[42px] w-[42px] place-items-center rounded-[10px] bg-(--blue-soft) text-[1.3rem] text-(--c21-blue)";
export const badgeBase = "mb-3 inline-block rounded-full px-[9px] py-1 text-[.76rem] font-[750]";
export const badge = `${badgeBase} bg-(--blue-soft) text-(--c21-blue)`;
export const badgeLive = `${badgeBase} bg-[#dcfce7] text-[#14532d]`;
export const badgeDraft = `${badgeBase} bg-[#fef3c7] text-[#78350f]`;
export const eventDate = "min-w-[68px] rounded-lg bg-(--c21-gold) px-2 py-2.5 text-center text-[.78rem] font-extrabold text-[#1a2430]";

const band = "flex flex-col items-start gap-5 px-5 py-[34px] min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between min-[768px]:gap-[30px] min-[768px]:px-[max(24px,calc((100%-var(--content-width))/2))] min-[768px]:py-12 [&_h2]:mb-3 [&_p:last-child]:mb-0 [&_p:last-child]:max-w-[650px] [&_p:last-child]:text-(--muted)";
export const familyBand = `${band} bg-(--surface-soft)`;
export const donateBanner = `${band} bg-(--blue-tint)`;
export const faqList = "[&_details]:border-b [&_details]:border-(--line) [&_details]:py-[18px] [&_summary]:cursor-pointer [&_summary]:font-[750] [&_details_p]:mt-3 [&_details_p]:mb-0 [&_details_p]:text-(--muted)";

export const pageMain = `mx-auto min-h-[54vh] pt-[34px] pb-[60px] min-[768px]:pt-12 min-[768px]:pb-22 w-[calc(100%-32px)] min-[768px]:w-[min(100%-48px,var(--content-width))]`;
export const pageHeading = "mb-9 max-w-[760px] [&_h1]:mt-1.5 [&_h1]:mb-3 [&_h1]:text-[length:clamp(2.35rem,5vw,3.8rem)] [&>p:last-child]:max-w-[720px] [&>p:last-child]:text-[1.12rem] [&>p:last-child]:text-(--muted)";
export const articleMain = "max-w-[820px] [&_h1]:mt-2.5 [&_h1]:mb-[18px]";
export const statusPage = "mx-auto max-w-[720px] pt-20! pb-20! text-center [&>p:not(:first-child)]:mx-auto [&>p:not(:first-child)]:mb-6 [&>p:not(:first-child)]:text-(--muted)";
export const statusIcon = "mx-auto mb-5 grid h-[58px] w-[58px] place-items-center rounded-full bg-(--c21-gold) text-[1.8rem] font-extrabold";
export const filterRow = "mb-6 flex flex-wrap items-center gap-3.5 [&_label]:font-[750] [&_select]:w-auto [&_select]:min-w-[190px]";
export const filterNote = "text-[.9rem] text-(--muted)";
export const notice = "my-[18px] rounded-r-lg border-l-4 border-(--c21-gold) bg-(--gold-tint) p-4";
export const contactDetails = "mt-[18px] grid gap-1.5 p-0 not-italic [overflow-wrap:anywhere]";
export const videoFrame = "relative my-4 aspect-video w-[min(100%,760px)] overflow-hidden rounded-xl bg-(--surface-soft) [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0";
export const videoCaption = "text-(--muted)";

export const floatingControls = "fixed right-4 bottom-[72px] z-40 flex flex-col items-center gap-2.5";
export const floatingControl = "grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-(--line) bg-(--surface) text-[1.35rem] text-(--ink) shadow-[0_3px_14px_rgb(15_23_42/.22)]";
export const settingsPopover = "fixed right-4 bottom-32 z-41 max-h-[min(72dvh,620px)] w-[min(360px,calc(100vw-32px))] overflow-auto rounded-xl border border-(--line) bg-(--surface) p-5 text-(--ink) shadow-[0_12px_38px_rgb(15_23_42/.28)] [&_h2]:mb-4 [&_h2]:text-[1.35rem] [&_fieldset]:m-0 [&_fieldset]:mb-4 [&_fieldset]:border-0 [&_fieldset]:p-0 [&_legend]:mb-1.5 [&_legend]:font-[750]";
export const preferenceOptions = "flex flex-wrap gap-2 [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-[7px] [&_button]:border [&_button]:border-(--line) [&_button]:bg-(--surface-soft) [&_button]:px-3 [&_button]:py-2 [&_button]:text-(--ink) [&_button[aria-pressed=true]]:border-(--link-color) [&_button[aria-pressed=true]]:shadow-[inset_0_0_0_1px_var(--link-color)]";
export const settingsLinks = "my-2 flex flex-wrap gap-3 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center";
export const settingsFeedback = "mt-2 mb-0 min-h-[1.6em] text-[.9rem] text-(--muted)";
export const privacyBackdrop = "fixed inset-0 z-60 grid place-items-center bg-black/[.58] p-4";
export const privacyModal = "w-[min(480px,100%)] rounded-[14px] border border-(--line) bg-(--surface) p-6 text-(--ink) shadow-[0_18px_56px_rgb(0_0_0/.35)] [&_h2]:mb-4 [&_h2]:text-[1.35rem] [&>p]:text-(--muted)";
export const privacyChoice = "flex min-h-11 items-center gap-2.5 [&_input]:m-0 [&_input]:min-h-5 [&_input]:w-5 [&_input]:flex-none";
export const privacyActions = "mt-[18px] flex flex-wrap justify-end gap-2";
