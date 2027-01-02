import Link from "next/link";
import { FormStatus } from "@/components/FormStatus";
import { SiteFrame } from "@/components/SiteFrame";
import { buttonClass } from "@/lib/button-classes";
import { findSubscriptionCodeForReference, getPaystackSecret } from "@/lib/donation-service.server";
import { readManageToken } from "@/lib/manage-token";
import { createPaystackClient } from "@/lib/paystack";
import { eyebrow } from "@/lib/ui-classes";
import { pageMain, statusPage } from "@/lib/page-classes";

export const metadata = { title: "Manage your monthly gift", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function resolveLink(token: string | undefined): Promise<{ url?: string; error?: string }> {
  const secret = getPaystackSecret();
  if (!secret) return { error: "Subscription management is not configured yet." };
  const reference = token ? readManageToken(token, secret) : null;
  if (!reference) return { error: "This management link is invalid or has expired. Use the link on your latest donation receipt or contact Chromosome 21 Down Syndrome Care Foundation." };
  const code = await findSubscriptionCodeForReference(reference);
  if (!code) return { error: "Your subscription is still being set up. Please try again in a few minutes." };
  try { return { url: await createPaystackClient(secret).manageLink(code) }; }
  catch { return { error: "Paystack could not open your subscription page right now. Please try again shortly." }; }
}

export default async function ManageDonationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const { url, error } = await resolveLink(token);
  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${statusPage}`}>
    <p className={eyebrow}>Monthly giving</p>
    <h1>Manage your monthly gift</h1>
    {url ? <>
      <FormStatus status={{ text: "Your secure Paystack subscription page is ready. The link is short-lived.", failed: false }} className="text-(--ink)" />
      <p><a className={buttonClass("primary")} href={url} rel="noopener noreferrer">Update card or cancel on Paystack</a></p>
    </> : <>
      <FormStatus status={{ text: error ?? "", failed: true }} className="mx-auto max-w-[560px] font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300" />
      <p><Link className={buttonClass("primary")} href="/contact">Contact Chromosome 21 Down Syndrome Care Foundation</Link></p>
    </>}
  </main></SiteFrame>;
}
