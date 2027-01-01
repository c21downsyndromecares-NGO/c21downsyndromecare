import { notFound } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { adminLogin } from "@/lib/admin-classes";
import { AdminMfaChallenge } from "../../mfa/AdminMfaChallenge";
import { AdminMfaEnroll } from "../../mfa/AdminMfaEnroll";
import { AdminFactorManager } from "../../mfa/AdminFactorManager";
import { AdminPasskeySignIn } from "../../mfa/AdminPasskeySignIn";
import { AdminPasskeyRegister } from "../../mfa/AdminPasskeyRegister";
import { AdminShell } from "../../AdminShell";

export const metadata = { title: "Admin MFA layout check", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Placeholder pattern, not a scannable code. Renders the real components in preview mode (no Supabase calls, no session).
const cells = Array.from({ length: 21 * 21 }, (_, i) => ({ x: i % 21, y: Math.floor(i / 21) })).filter(({ x, y }) => ((x * 7 + y * 13 + x * y) % 3 === 0) || (x < 7 && y < 7 && (x === 0 || y === 0 || x === 6 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5))));
const qr = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#fff"/>${cells.map(({ x, y }) => `<rect x="${x}" y="${y}" width="1" height="1"/>`).join("")}</svg>`)}`;
const factors = [
  { id: "f1", type: "totp" as const, name: "Authenticator 2027-01-01", createdAt: "2027-01-01T09:00:00Z" },
  { id: "f2", type: "webauthn" as const, name: "Passkey 2027-01-01", createdAt: "2027-01-01T09:05:00Z" },
];

// Static fixture for the Playwright MFA screenshots; 404 unless the server runs with E2E_ADMIN_FIXTURE=1. It never grants access to real admin data.
export default async function AdminMfaLayoutCheck({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  const { view } = await searchParams;
  if (view === "manage") {
    return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
      <h1>Two-step verification</h1>
      <div className="mt-6 grid max-w-[720px] gap-6"><AdminFactorManager factors={factors} preview /><AdminPasskeyRegister preview /><AdminMfaEnroll mode="add" preview={{ qr, secret: "JBSW Y3DP EHPK 3PXP" }} /></div>
    </AdminShell>;
  }
  if (view === "login") {
    return <main className={adminLogin}><Brand /><h1>Administration</h1><p>Sign in with an authorised administrator account to continue.</p><AdminPasskeySignIn preview />
      <form className="w-full rounded-xl border border-(--line) p-6 [&_label]:mt-4 [&_label]:mb-1.5 [&_label]:block [&_label]:font-bold [&_input]:min-h-11 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-(--line) [&_input]:px-3"><label htmlFor="e">Email address</label><input id="e" type="email" /><label htmlFor="p">Password</label><input id="p" type="password" /></form></main>;
  }
  const challenge = view !== "enroll" && view !== "enroll-off";
  return <main className={adminLogin}><Brand /><h1>{challenge ? "Two-step verification" : "Admin security setup"}</h1>
    {challenge ? <AdminMfaChallenge email="fixture@example.invalid" factors={view === "totp" ? [factors[0]] : factors} preview /> : <AdminMfaEnroll mode="setup" webauthnUnavailable={view === "enroll-off"} preview={{ qr, secret: "JBSW Y3DP EHPK 3PXP" }} />}
    <Link href="/">Return to Chromosome 21 Down Syndrome Care Foundation</Link></main>;
}
