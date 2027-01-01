import { eyebrow } from "@/lib/ui-classes";
import { BackToAdmin } from "./BackToAdmin";
import { NewsletterOutreach } from "./NewsletterOutreach";

type Summary = Parameters<typeof NewsletterOutreach>[0]["summary"];

export function NewsletterWorkspace({ summary, siteUrl, endpoint }: { summary: Summary; siteUrl: string; endpoint?: string }) {
  return <>
    <BackToAdmin />
    <p className={eyebrow}>Newsletter &amp; email outreach</p>
    <h1 className="mt-0">Newsletter &amp; Email Outreach</h1>
    <NewsletterOutreach summary={summary} siteUrl={siteUrl} endpoint={endpoint} />
  </>;
}
