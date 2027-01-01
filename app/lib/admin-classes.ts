// Admin dashboard classes as Tailwind utilities (see .github/copilot-instructions.md).
const controls = "[&_:is(input,select,textarea)]:min-h-11 [&_:is(input,select,textarea)]:rounded-md [&_:is(input,select,textarea)]:border-(--line) [&_:is(input,select,textarea)]:bg-(--surface) [&_:is(input,select,textarea)]:px-3 [&_:is(input,select,textarea)]:py-2.5 [&_:is(input,select,textarea)]:text-(--ink) [&_:is(input,select,textarea)]:font-[inherit] [[data-theme=dark]_&]:[&_:is(input,select,textarea)]:border-slate-500";

export const adminLogin = "m-auto flex min-h-screen pt-[calc(2rem+var(--site-banner-bottom,0px))] pb-8 w-[min(100%-40px,540px)] flex-col items-start justify-center [&_.brand-logo]:mb-6";
export const adminShell = "grid min-h-screen grid-cols-[minmax(0,1fr)] min-[1024px]:grid-cols-[260px_minmax(0,1fr)]";
// pb-44 keeps the last button clear of the floating scroll/settings buttons on phones.
export const adminMain = "min-w-0 px-4 pt-6 pb-44 min-[1024px]:p-10";
export const adminSidebar = "sticky top-0 z-30 flex max-h-screen flex-col gap-3.5 overflow-y-auto border-b border-(--line) bg-(--surface-soft) px-4 py-2.5 min-[1024px]:h-screen min-[1024px]:border-r min-[1024px]:border-b-0 min-[1024px]:py-5 [&_.brand-logo]:w-[170px] [&_nav]:flex [&_nav]:flex-col [&_nav]:gap-0.5 [&_nav_a]:block [&_nav_a]:rounded-md [&_nav_a]:p-2 [&_nav_a]:text-(--ink) [&_nav_a]:no-underline [&_nav_a:hover]:bg-(--blue-soft) [&_nav_a[aria-current=page]]:bg-(--blue-soft) [&_nav_a[aria-current=page]]:font-bold";
export const adminSidebarBar = "flex items-center justify-between gap-3";
export const adminBrand = "inline-flex";
export const adminNavPanel = "hidden max-h-[calc(100vh-80px)] flex-col gap-3.5 overflow-y-auto data-[open=true]:flex min-[1024px]:flex min-[1024px]:max-h-none min-[1024px]:overflow-visible";
export const adminRole = "m-0 text-[.85rem] text-(--muted) capitalize";
export const adminNavFooter = "mt-2 flex flex-col gap-2.5 border-t border-(--line) pt-3";
export const adminUser = "text-[.85rem] text-(--muted) [overflow-wrap:anywhere]";

const tileBase = "rounded-lg border border-(--line) bg-(--surface) font-semibold text-(--ink) no-underline hover:border-(--c21-blue)";
export const adminTile = `${tileBase} px-4 py-3.5`;
export const adminGrid = "grid grid-cols-1 gap-3.5 min-[768px]:grid-cols-2 min-[1024px]:grid-cols-3 [&_p]:mb-0 [&_p]:text-(--muted)";
export const adminCardGrid = "mt-5 grid list-none grid-cols-1 gap-3.5 p-0 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-3";
export const adminCard = "group flex h-full w-full min-h-11 flex-col gap-2 rounded-xl border border-(--line) bg-(--surface) p-4 text-(--ink) no-underline transition-colors hover:border-(--c21-blue) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus) motion-reduce:transition-none min-[700px]:p-5";
export const adminStatus = "my-[30px] max-w-[760px] rounded-[10px] border border-(--line) bg-(--surface-soft) p-5";
export const adminHeading = "mt-[18px] mb-6 flex flex-col items-start justify-between gap-5 min-[768px]:flex-row min-[768px]:items-center [&_p]:text-(--muted)";
export const adminRecordForm = "my-6 [&_h2]:mb-2";
export const adminField = `grid gap-[7px] ${controls} [&_small]:text-(--muted) [&_textarea]:resize-y`;
export const adminSearch = `mt-6 mb-3.5 flex max-[768px]:pr-16 flex-wrap items-end gap-2.5 ${controls} [&_label]:basis-full [&_label]:font-bold [&_input]:flex-[1_1_200px] min-[768px]:[&_input]:max-w-[440px] min-[768px]:[&_input]:flex-none`;
export const adminTableWrap = "w-full overflow-x-auto rounded-lg border border-(--line)";
export const adminTable = "w-full border-collapse text-left [&_th]:bg-(--surface-soft) [&_th]:capitalize [&_:is(th,td)]:border-b [&_:is(th,td)]:border-(--line) [&_:is(th,td)]:p-3 [&_:is(th,td)]:align-top";
export const adminRowActions = "flex min-w-[180px] flex-wrap gap-2";
export const adminWorkflowForm = `grid gap-1.5 ${controls}`;
export const adminPagination = "my-5 flex items-center justify-center gap-4";
export const adminMediaGrid = "grid grid-cols-1 gap-4 min-[768px]:grid-cols-2";
export const adminMediaCard = "rounded-[10px] border border-(--line) p-5 [overflow-wrap:anywhere] [&>p]:text-(--muted)";
export const adminMediaPublish = "mt-3.5";
export const adminMoveForm = "inline-flex gap-1.5";
export const inlineUpload = "my-2 rounded-lg border border-dashed border-[#94a3b8] p-3 [&_input[type=file]]:max-w-full";
export const panel = "my-3 rounded-lg border border-(--line) bg-(--surface-soft) px-3 py-2.5 [&_summary]:cursor-pointer [&_summary]:font-bold";
export const liveFields = "mt-2.5 grid gap-2 [&_dt]:text-[.78rem] [&_dt]:font-bold [&_dt]:text-(--muted) [&_dd]:m-0 [&_dd]:whitespace-pre-wrap [&_dd]:[overflow-wrap:anywhere]";
export const historyList = "my-2.5 grid list-none gap-3 p-0 [&_li]:border-b [&_li]:border-(--line) [&_li]:pb-2.5 [&_form]:flex [&_form]:flex-wrap [&_form]:gap-2";
export const repeater = "my-3 min-w-0 rounded-lg border border-(--line) p-3 [&_legend]:px-1.5 [&_legend]:font-bold [&_ol]:mt-0 [&_ol]:mb-2.5 [&_ol]:grid [&_ol]:list-none [&_ol]:gap-2.5 [&_ol]:p-0";
export const repeaterRow = "min-w-0 rounded-lg border border-(--line) bg-(--surface-soft) p-3";
export const repeaterFields = "grid min-w-0 gap-1.5 [&_:is(input,textarea,select)]:w-full [&_:is(input,textarea,select)]:max-w-full";
export const repeaterActions = "mt-2.5 flex flex-wrap gap-2";
