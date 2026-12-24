import Link from "next/link";
import { buttonClass } from "@/lib/button-classes";
import { appreciationDetails, type AppreciationInput } from "@/lib/donation-appreciation";

export function DonationAppreciation({ donation, manageToken }: { donation: AppreciationInput; manageToken: string | null }) {
  const details = appreciationDetails(donation, manageToken);
  const rows: [string, string][] = [["Amount paid", details.amount], ["Contribution type", details.typeLabel], ["Payment reference", details.reference]];
  return <section aria-labelledby="appreciation-title" data-testid="donation-appreciation" className="mx-auto mt-6 max-w-[560px] rounded-xl border border-(--line) border-t-4 border-t-(--c21-gold) bg-(--surface) p-5 text-left shadow-sm min-[640px]:p-7">
    <p className="m-0 flex items-center justify-between gap-3">
      <span className="font-bold text-(--c21-blue)">Chromosome 21 Down Syndrome Care Foundation</span>
      <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-800 [[data-theme=dark]_&]:bg-green-900 [[data-theme=dark]_&]:text-green-200" data-testid="verified-badge">✓ {details.badge}</span>
    </p>
    <h2 id="appreciation-title" className="mt-3 mb-2 text-2xl">Thank you for your generosity</h2>
    <p className="m-0 text-(--ink)">Your gift helps families and children in the Down syndrome community. We are grateful for your support.</p>
    <dl className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-[auto_1fr] min-[480px]:gap-x-6 [&_dd]:m-0 [&_dd]:break-all [&_dt]:font-bold">
      {rows.map(([label, value]) => <div key={label} className="grid grid-cols-subgrid min-[480px]:col-span-2"><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {details.cadenceNote && <p className="mt-4 mb-0">{details.cadenceNote}{details.manageHref && <> You can update your card or cancel any time from <Link href={details.manageHref}>your subscription page</Link>.</>}</p>}
    <div className="mt-6 flex flex-wrap gap-3">
      <Link className={buttonClass("primary")} href="/">Return Home</Link>
      <Link className={buttonClass("outline")} href="/donate">Donate Again</Link>
    </div>
  </section>;
}
