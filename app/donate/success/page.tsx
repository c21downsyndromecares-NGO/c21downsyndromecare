import { redirect } from "next/navigation";

// Legacy return URL from donations started before the callback moved to /donate/callback.
export default async function LegacyDonationSuccess({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const query = await searchParams;
  const reference = query.reference ?? query.trxref;
  redirect(reference ? `/donate/callback?reference=${encodeURIComponent(reference)}` : "/donate/callback");
}
