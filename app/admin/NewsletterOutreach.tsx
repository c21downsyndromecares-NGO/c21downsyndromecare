"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { parseRecipientList, maxAdHocRecipients, defaultNewsletterSignature } from "@/lib/newsletter";
import { renderBrandedEmail } from "@/lib/newsletter-email";

type Summary = {
  available: boolean; emailConfigured: boolean; signature: string; senders: { single: string; bulk: string };
  counts: { active: number; total: number; unsubscribed: number };
  campaigns: { id: string; subject: string; recipient_count: number; sent_count: number; failed_count: number; status: string; created_at: string }[];
};

const field = "min-h-11 w-full rounded-md border border-(--line) bg-(--surface) px-3 py-2.5 text-(--ink) [font:inherit] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
const btn = "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md border-2 px-4 py-2 text-sm font-bold no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus) disabled:cursor-not-allowed disabled:opacity-60";
const btnPrimary = `${btn} border-transparent bg-(--button-blue) text-white hover:bg-(--blue-hover)`;
const btnOutline = `${btn} border-(--link-color) bg-transparent text-(--link-color)`;
const legend = "mb-2 p-0 text-base font-bold";

export function NewsletterOutreach({ summary, siteUrl, endpoint = "/api/admin/newsletter" }: { summary: Summary; siteUrl: string; endpoint?: string }) {
  const [mode, setMode] = useState<"all" | "specific">("all");
  const [chips, setChips] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [chipError, setChipError] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [signature, setSignature] = useState(summary.signature || defaultNewsletterSignature);
  const [savedSignature, setSavedSignature] = useState(summary.signature);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("light");
  const [busy, setBusy] = useState<"" | "send" | "signature">("");
  const [status, setStatus] = useState<{ text: string; failed: boolean }>({ text: "", failed: false });
  const confirm = useRef<HTMLDialogElement>(null);

  const recipientCount = mode === "all" ? summary.counts.active : chips.length;
  const canSend = summary.available && summary.emailConfigured && subject.trim() !== "" && body.trim() !== "" && recipientCount > 0 && busy === "";
  const sendLabel = mode === "all" ? `Send to ${summary.counts.active} subscriber${summary.counts.active === 1 ? "" : "s"}` : `Send to ${chips.length} recipient${chips.length === 1 ? "" : "s"}`;
  const senderAddress = (summary.senders[mode === "specific" ? "single" : "bulk"].match(/<([^>]+)>/) ?? [])[1] ?? summary.senders[mode === "specific" ? "single" : "bulk"];

  // The admin CSP only allows same-origin images, so the preview loads the logo from this site; sent emails use the absolute URL.
  const preview = useMemo(() => renderBrandedEmail({
    subject: subject.trim() || "Your subject line appears here",
    body: body.trim() || "Write your message on the left. Leave a blank line between paragraphs, start a line with ## for a heading, - for a bullet list, or 1. for a numbered list.",
    signature, siteUrl, unsubscribeUrl: `${siteUrl}/unsubscribe?token=preview`,
  }).html.replace(`${siteUrl}/logo192.png`, "/logo192.png").replace("</head>", `<style>.email-brand-header{background-color:${previewTheme === "dark" ? "#1B2A38" : "#ffffff"}!important}.email-brand-wordmark{color:${previewTheme === "dark" ? "#3B82F6" : "#1f2937"}!important}</style></head>`), [subject, body, signature, siteUrl, previewTheme]);

  function commitChips(raw: string) {
    const { valid, invalid } = parseRecipientList(raw);
    const next = [...chips];
    for (const email of valid) if (!next.includes(email) && next.length < maxAdHocRecipients) next.push(email);
    setChips(next);
    setDraft(invalid.join(", "));
    setChipError(invalid.length ? `Not a valid email: ${invalid.join(", ")}` : next.length >= maxAdHocRecipients ? `You can add up to ${maxAdHocRecipients} addresses at a time.` : "");
  }

  function onChipKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") { event.preventDefault(); commitChips(draft); }
    else if (event.key === "Backspace" && !draft && chips.length) setChips(chips.slice(0, -1));
  }

  async function saveSignature() {
    setBusy("signature");
    setStatus({ text: "", failed: false });
    try {
      const response = await fetch(`${endpoint}/signature`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ signature }) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "The signature could not be saved.");
      setSavedSignature(signature);
      setStatus({ text: "Signature saved. It will be used for every future email.", failed: false });
    } catch (error) { setStatus({ text: error instanceof Error ? error.message : "The signature could not be saved.", failed: true }); }
    finally { setBusy(""); }
  }

  async function send() {
    confirm.current?.close();
    setBusy("send");
    setStatus({ text: "Sending…", failed: false });
    try {
      const response = await fetch(`${endpoint}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, recipients: mode === "specific" ? chips : [], subject, body, signature, confirmAll: mode === "all" }) });
      const data = await response.json().catch(() => ({})) as { error?: string; sent?: number; failed?: number; logged?: boolean };
      if (!response.ok) throw new Error(data.error ?? "The email could not be sent.");
      const failed = data.failed ?? 0;
      setStatus({ text: `Delivered to Resend for ${data.sent ?? 0} recipient${data.sent === 1 ? "" : "s"}${failed ? `; ${failed} could not be sent` : ""}.${data.logged === false ? " The campaign log is unavailable (apply the newsletter migration)." : ""}`, failed: failed > 0 });
      if (!failed) { setSubject(""); setBody(""); }
    } catch (error) { setStatus({ text: error instanceof Error ? error.message : "The email could not be sent.", failed: true }); }
    finally { setBusy(""); }
  }

  function requestSend() {
    if (!canSend) return;
    if (mode === "all") confirm.current?.showModal(); else void send();
  }

  return <section aria-labelledby="newsletter-outreach-title" data-testid="newsletter-outreach" className="mt-6 rounded-xl border border-(--line) bg-(--surface-soft) p-4 min-[768px]:p-6">
    <h2 id="newsletter-outreach-title" className="m-0 text-xl font-bold">Newsletter &amp; Email Outreach</h2>
    <p className="m-0 mt-1 text-sm text-(--muted)">Manage subscribers and send branded emails without leaving the admin.</p>
    {!summary.available && <p role="status" className="mt-3 mb-0 rounded-md border border-amber-500 px-3 py-2 text-sm font-semibold">Subscriber storage is not ready. See the &ldquo;Newsletter &amp; Subscriber System&rdquo; check in Sitewide Health for the exact fix.</p>}
    {summary.available && !summary.emailConfigured && <p role="status" className="mt-3 mb-0 rounded-md border border-amber-500 px-3 py-2 text-sm font-semibold">Resend is not fully configured, so sending is disabled. See Sitewide Health.</p>}

    <div className="mt-5 grid gap-5 min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 content-start gap-5">
        <div className="rounded-lg border border-(--line) bg-(--surface) p-4">
          <h3 className="m-0 text-base font-bold">Subscribers &amp; reports</h3>
          <dl className="m-0 mt-3 grid grid-cols-3 gap-2 text-center">
            {([["Active Subscribers", summary.counts.active], ["Total All-Time", summary.counts.total], ["Unsubscribed", summary.counts.unsubscribed]] as const).map(([label, value]) => <div key={label} className="rounded-md border border-(--line) px-1 py-2">
              <dd data-testid={`stat-${label.split(" ")[0].toLowerCase()}`} className="m-0 text-2xl font-extrabold text-(--c21-blue)">{value}</dd><dt className="text-xs text-(--muted)">{label}</dt>
            </div>)}
          </dl>
          <div className="mt-3 flex flex-col gap-2 min-[481px]:flex-row">
            <a className={btnOutline} href={`${endpoint}/export?format=xlsx`} download>Export Excel (.xlsx)</a>
            <a className={btnOutline} href={`${endpoint}/export?format=docx`} download>Export Word (.docx)</a>
          </div>
        </div>

        <form className="grid gap-4 rounded-lg border border-(--line) bg-(--surface) p-4" onSubmit={(event) => { event.preventDefault(); requestSend(); }}>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className={legend}>Recipients</legend>
            <div className="grid gap-2 min-[481px]:grid-cols-2">
              {([["all", `All Active Subscribers (${summary.counts.active})`], ["specific", "Single or multiple emails"]] as const).map(([value, label]) => <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-(--line) px-3 has-checked:border-(--c21-blue) has-checked:bg-(--blue-soft)">
                <input type="radio" name="recipient-mode" className="size-5" checked={mode === value} onChange={() => setMode(value)} /> <span className="text-sm font-semibold">{label}</span>
              </label>)}
            </div>
          </fieldset>
          <p data-testid="outreach-sender" className="m-0 text-sm text-(--muted)">Sending from: <strong className="text-(--ink)">{senderAddress}</strong></p>

          {mode === "specific" && <div>
            <label htmlFor="outreach-recipients" className="mb-1 block font-bold">Email addresses</label>
            <div className="flex flex-wrap gap-2 rounded-md border border-(--line) p-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-(--focus)">
              {chips.map((email) => <span key={email} className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full bg-(--blue-soft) pl-3 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
                <button type="button" aria-label={`Remove ${email}`} className="grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-lg focus-visible:outline-3 focus-visible:outline-(--focus)" onClick={() => setChips(chips.filter((item) => item !== email))}>×</button>
              </span>)}
              <input id="outreach-recipients" type="text" inputMode="email" autoComplete="off" className="min-h-11 min-w-40 flex-1 border-0 bg-transparent px-1 text-(--ink) [font:inherit] outline-none" placeholder={chips.length ? "Add another…" : "name@example.com, press Enter"} value={draft} aria-describedby="outreach-recipient-help" aria-invalid={chipError !== ""}
                onChange={(event) => { setDraft(event.target.value); if (/[,;\s]$/.test(event.target.value)) commitChips(event.target.value); }} onKeyDown={onChipKey} onBlur={() => { if (draft.trim()) commitChips(draft); }} onPaste={(event) => { event.preventDefault(); commitChips(`${draft} ${event.clipboardData.getData("text")}`); }} />
            </div>
            <p id="outreach-recipient-help" className="m-0 mt-1 text-xs text-(--muted)">Separate addresses with a comma or Enter. Useful for test emails and partner notes (up to {maxAdHocRecipients}).</p>
            <p role="alert" className="m-0 mt-1 min-h-5 text-sm font-semibold text-red-700 [[data-theme=dark]_&]:text-red-300">{chipError}</p>
          </div>}

          <div><label htmlFor="outreach-subject" className="mb-1 block font-bold">Subject line</label>
            <input id="outreach-subject" className={field} maxLength={150} value={subject} onChange={(event) => setSubject(event.target.value)} /></div>
          <div><label htmlFor="outreach-body" className="mb-1 block font-bold">Message</label>
            <textarea id="outreach-body" className={`${field} min-h-48 resize-y`} rows={8} maxLength={20000} value={body} onChange={(event) => setBody(event.target.value)} aria-describedby="outreach-body-help" />
            <p id="outreach-body-help" className="m-0 mt-1 text-xs text-(--muted)">Blank line = new paragraph. <code>## Heading</code> for a heading. Start lines with <code>- </code> or <code>* </code> for bullets, or <code>1. </code> for a numbered list.</p></div>
          <div><label htmlFor="outreach-signature" className="mb-1 block font-bold">Signature</label>
            <textarea id="outreach-signature" className={`${field} resize-y`} rows={3} maxLength={1000} value={signature} onChange={(event) => setSignature(event.target.value)} />
            <button type="button" className={`${btnOutline} mt-2`} onClick={() => void saveSignature()} disabled={busy !== "" || signature.trim() === "" || signature === savedSignature}>{busy === "signature" ? "Saving…" : "Save signature"}</button></div>

          <button type="submit" className={`${btnPrimary} w-full min-[481px]:w-fit`} disabled={!canSend} data-testid="send-button">{busy === "send" ? "Sending…" : sendLabel}</button>
          <p role="status" aria-live="polite" data-testid="outreach-status" className={`m-0 min-h-6 text-sm font-semibold ${status.failed ? "text-red-700 [[data-theme=dark]_&]:text-red-300" : ""}`}>{status.text}</p>
        </form>
      </div>

      <div className="min-w-0 rounded-lg border border-(--line) bg-(--surface) p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-base font-bold">Live Branded Email Preview</h3>
          <div role="group" aria-label="Preview size" className="flex gap-2">
            {(["desktop", "mobile"] as const).map((item) => <button key={item} type="button" aria-pressed={device === item} onClick={() => setDevice(item)} className={`${btn} ${device === item ? "border-transparent bg-(--button-blue) text-white" : "border-(--link-color) bg-transparent text-(--link-color)"} capitalize`}>{item}</button>)}
          </div>
          <div role="group" aria-label="Preview theme" className="flex gap-2">
            {(["light", "dark"] as const).map((item) => <button key={item} type="button" aria-pressed={previewTheme === item} onClick={() => setPreviewTheme(item)} className={`${btn} ${previewTheme === item ? "border-transparent bg-(--button-blue) text-white" : "border-(--link-color) bg-transparent text-(--link-color)"} capitalize`}>{item}</button>)}
          </div>
        </div>
        <div className="mt-3 overflow-x-auto rounded-md border border-(--line) bg-[#f3f6f9]">
          <iframe title={`Email preview (${device})`} sandbox="" srcDoc={preview} data-testid="email-preview" className={`mx-auto block h-[640px] border-0 ${device === "mobile" ? "w-[375px] max-w-full" : "w-full min-w-0"}`} />
        </div>
        {summary.campaigns.length > 0 && <div className="mt-4"><h4 className="m-0 text-sm font-bold">Recent campaigns</h4>
          <ul className="m-0 mt-1 list-none p-0 text-sm">{summary.campaigns.map((campaign) => <li key={campaign.id} className="border-b border-(--line) py-1.5 [overflow-wrap:anywhere]"><strong>{campaign.subject}</strong> · {campaign.sent_count}/{campaign.recipient_count} sent · {campaign.status} · {campaign.created_at.slice(0, 10)}</li>)}</ul></div>}
      </div>
    </div>

    <dialog ref={confirm} aria-labelledby="outreach-confirm-title" className="m-auto w-[min(100%-32px,440px)] rounded-xl border border-(--line) bg-(--surface) p-6 text-(--ink) backdrop:bg-black/60">
      <h3 id="outreach-confirm-title" className="m-0 text-lg font-bold">Send to all active subscribers?</h3>
      <p className="mt-3 mb-0">This emails <strong>{summary.counts.active} subscriber{summary.counts.active === 1 ? "" : "s"}</strong> with the subject &ldquo;{subject}&rdquo;. It cannot be undone.</p>
      <div className="mt-5 flex flex-col-reverse gap-2 min-[481px]:flex-row min-[481px]:justify-end">
        <button type="button" className={btnOutline} onClick={() => confirm.current?.close()} autoFocus>Cancel</button>
        <button type="button" className={btnPrimary} onClick={() => void send()} data-testid="confirm-send">Yes, send to everyone</button>
      </div>
    </dialog>
  </section>;
}
