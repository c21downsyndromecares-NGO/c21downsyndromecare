import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusPage } from "@/lib/page-classes";
import { isUnsubscribeToken, newsletterFriendlyError } from "@/lib/newsletter";
import { findByToken, setSubscriptionByToken } from "@/lib/newsletter-service.server";
import { resubscribe } from "./actions";

export const metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string; state?: string }> }) {
  const { token, state } = await searchParams;
  const valid = isUnsubscribeToken(token);
  let view: "invalid" | "unsubscribed" | "resubscribed" | "failed" | "error" = "invalid";
  if (valid) {
    const found = await findByToken(token);
    if (!found) view = "invalid";
    else if (state === "resubscribed" && found.status === "subscribed") view = "resubscribed";
    else if (state === "failed") view = "failed";
    else view = (await setSubscriptionByToken(token, "unsubscribed")) ? "unsubscribed" : "error";
  }
  const status = "mt-5 rounded-lg border border-(--line) bg-(--surface) p-4";
  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${statusPage}`}>
    <p className={eyebrow}>Email updates</p>
    {view === "unsubscribed" && <>
      <h1>You have been unsubscribed</h1>
      <p role="status" className={status}>You will no longer receive email updates from Chromosome 21 Down Syndrome Care Foundation. Thank you for having been part of our community.</p>
      <form action={resubscribe} className="mx-auto mt-6 grid max-w-xl gap-4 text-left">
        <h2 className="m-0 text-xl">Changed your mind?</h2>
        <input type="hidden" name="token" value={token} />
        <label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" name="consent" type="checkbox" required /> <span>I agree to receive Chromosome 21 Down Syndrome Care Foundation email updates again.</span></label>
        <button type="submit" className={buttonClass("gold", { extra: "min-h-11! w-full min-[481px]:w-fit" })}>Re-subscribe</button>
      </form>
    </>}
    {view === "resubscribed" && <><h1>Welcome back</h1><p role="status" className={status}>You are subscribed to Chromosome 21 Down Syndrome Care Foundation updates again. You can unsubscribe at any time from the link in any email.</p></>}
    {view === "failed" && <><h1>We could not re-subscribe you</h1><p role="alert" className={status}>{newsletterFriendlyError}</p></>}
    {view === "error" && <><h1>We could not update your preference</h1><p role="alert" className={status}>{newsletterFriendlyError}</p></>}
    {view === "invalid" && <><h1>Unsubscribe link not recognised</h1><p className={status}>Use the unsubscribe link at the bottom of the most recent email you received from us. If you need help, contact us and we will remove your address.</p></>}
    <p className="mt-8"><Link className={buttonClass("outline", { extra: "min-h-11!" })} href="/">Return to the website</Link></p>
  </main></SiteFrame>;
}
