"use client";

import { ConsentPublish } from "./ConsentPublish";
import { InlineMediaUpload } from "./InlineMediaUpload";
import { ButtonFields, DestinationList, FaqRows, FooterColumnRows, GalleryRows, LinkRows, type FaqItem, type FooterColumn, type GalleryItem, type LinkItem } from "./RepeaterFields";
import Image from "next/image";
import Link from "next/link";
import { useActionState, useMemo, useRef, useState } from "react";
import type { SectionMedia } from "@/components/SectionView";
import type { LiveContent } from "@/lib/live-content";
import { getSlotSeed, parseSectionContent, sectionSchemas, type SectionContent, type SectionSlot } from "@/lib/cms-sections";
import {
  publishSectionAction, reorderSectionsAction, restoreSectionAction, saveSection, type SectionActionState,
} from "./section-actions";
import { buttonClass } from "@/lib/button-classes";
import { sectionEditor } from "@/lib/layout-classes";
import { formStatus, formStatusError } from "@/lib/ui-classes";
import { badge } from "@/lib/page-classes";
import { formatUpdated, publicPathForRoute, sectionMessages, sectionStatus, type SectionStatus } from "@/lib/admin-ux";
import { adminMediaCard, historyList, liveFields, panel } from "@/lib/admin-classes";
import { ResponsivePagePreview, type PreviewSectionState } from "./ResponsivePagePreview";

export type AssetOption = { id: string; label: string; publishable: boolean; media: SectionMedia | null };
export type HistoryEntry = { id: string; created_at: string; reason: string; actor: string | null; isLive: boolean; summary: string };

const initial: SectionActionState = {};
const fieldTitles: Record<string, string> = {
  eyebrow: "Small heading above the title", title: "Title", description: "Description", heading: "Heading", body: "Text", tagline: "Tagline",
  ctaLabel: "Menu button text", ctaHref: "Menu button destination", primaryCta: "Main button", secondaryCta: "Second button",
  buttonLabel: "Button text", buttonHref: "Button destination", youtubeUrl: "YouTube link", caption: "Caption",
};
const fieldTitle = (name: string) => fieldTitles[name] ?? name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const pillBase = "inline-flex min-h-8 items-center rounded-full px-3 py-1 text-[.85rem] font-bold";
const pillClass: Record<SectionStatus, string> = {
  live: `${pillBase} bg-[#dcfce7] text-[#14532d]`,
  "unpublished-changes": `${pillBase} bg-[#fef3c7] text-[#78350f]`,
  "draft-only": `${pillBase} bg-[#fef3c7] text-[#78350f]`,
  original: `${pillBase} bg-(--blue-soft) text-(--c21-blue)`,
};
const helpText = "mt-1 block text-[.9rem] text-(--muted)";
const fieldHelp: Record<string, string> = {
  body: "Write normally — leave a blank line between paragraphs.",
  description: "One or two short sentences work best.",
  tagline: "A short line visitors read first.",
  youtubeUrl: "Paste the link from your browser’s address bar while watching the video.",
};

function Status({ state, success }: { state: SectionActionState; success?: string }) {
  return <>
    {state.error && <p role="alert" className={formStatusError}>{state.error}</p>}
    {state.success && <p role="status" className={formStatus}>{success ?? state.success}</p>}
    {state.warning && <p role="alert" className={formStatusError}>{state.warning}</p>}
  </>;
}

export function SectionEditor({ slot, sectionId, draft, published, live, history, historyNote, assets, canEdit, moveUp, moveDown, updatedAt = null, pageSections = [], pageTitle = slot.label, showLiveLink = true }: {
  slot: SectionSlot; sectionId: string | null; draft: unknown; published: unknown | null; live: LiveContent; history: HistoryEntry[]; historyNote: string | null;
  assets: AssetOption[]; canEdit: boolean; moveUp: string | null; moveDown: string | null; updatedAt?: string | null;
  pageSections?: PreviewSectionState[]; pageTitle?: string; showLiveLink?: boolean;
}) {
  const initialContent = useMemo(() => (draft == null ? getSlotSeed(slot) : parseSectionContent(slot.type, draft).content) as Record<string, unknown>, [slot, draft]);
  const [content, setContent] = useState<Record<string, unknown>>(initialContent);
  const [showPreview, setShowPreview] = useState(false);
  const lastField = useRef<HTMLElement | null>(null);
  const scrollPosition = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [heroButtonsOpen, setHeroButtonsOpen] = useState<boolean>(slot.type === "hero" && Boolean(
    (typeof content.primaryCta === "object" && content.primaryCta !== null && ((content.primaryCta as LinkItem).label || (content.primaryCta as LinkItem).href))
    || (typeof content.secondaryCta === "object" && content.secondaryCta !== null && ((content.secondaryCta as LinkItem).label || (content.secondaryCta as LinkItem).href))
  ));
  const [saveState, saveAction, savePending] = useActionState(saveSection, initial);
  const [publishState, publishAction, publishPending] = useActionState(publishSectionAction, initial);
  const [restoreState, restoreAction, restorePending] = useActionState(restoreSectionAction, initial);
  const [orderState, orderAction, orderPending] = useActionState(reorderSectionsAction, initial);

  const validation = sectionSchemas[slot.type].safeParse(content);
  const hasErrors = !validation.success;
  const status = sectionStatus({ published, saved: sectionId ? draft : null, editing: draft });
  const dirty = JSON.stringify(content) !== JSON.stringify(initialContent);
  const differsFromLive = published != null && JSON.stringify(parseSectionContent(slot.type, published).content) !== JSON.stringify(content);
  const updated = formatUpdated(updatedAt);
  const discard = () => {
    if (!window.confirm("Discard the changes you have not saved? This puts the text back to how it was when you opened this page.")) return;
    setContent(initialContent); setNotice(sectionMessages.discarded);
  };
  const revertToLive = () => {
    if (!window.confirm("Replace what you see here with the version that is live on the website? Nothing changes for visitors until you save and publish.")) return;
    setContent(parseSectionContent(slot.type, published).content as Record<string, unknown>);
    setNotice("Showing the live version. Press Save draft to keep this, or Discard unsaved changes to go back.");
  };
  const saveFormId = `save-${slot.route}-${slot.key}`.replace(/[^a-z0-9-]/gi, "_");
  const publishFormId = `publish-${slot.route}-${slot.key}`.replace(/[^a-z0-9-]/gi, "_");
  const mediaMap = Object.fromEntries(assets.filter((asset) => asset.publishable && asset.media).map((asset) => [asset.id, asset.media as SectionMedia]));
  const selected = typeof content.mediaAssetId === "string" ? assets.find((asset) => asset.id === content.mediaAssetId) : undefined;
  const mediaIds = JSON.stringify(content);
  const blockedAssets = assets.filter((asset) => !asset.publishable && mediaIds.includes(asset.id));
  const publishReason = !canEdit ? "You do not have permission to publish."
    : !sectionId || dirty ? "Save a draft first to enable publishing."
    : hasErrors ? "Fix the highlighted fields before publishing."
    : blockedAssets.length ? "Record photo permission before publishing."
    : publishPending ? "Publishing…" : null;
  const previewSections = pageSections.length
    ? pageSections.map((item) => item.slot.key === slot.key && item.slot.route === slot.route ? { slot, content: content as SectionContent } : item)
    : [{ slot, content: content as SectionContent }];

  const setField = (name: string, value: unknown) => setContent((current) => ({ ...current, [name]: value }));
  return <article className={`${adminMediaCard} ${sectionEditor.card}`} id={`section-${slot.key}`}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="m-0">{slot.label}</h3>
      {showLiveLink && <Link className="inline-flex min-h-11 items-center font-semibold" href={publicPathForRoute(slot.route)} target="_blank" rel="noopener">View live page ↗</Link>}
    </div>
    <p className="mt-2 mb-0 flex flex-wrap items-center gap-2 text-[.9rem] text-(--muted)" data-testid="section-status">
      <span className={pillClass[status.status]}>{status.label}</span>
      {dirty && <span className={`${pillBase} bg-[#fee2e2] text-[#7f1d1d]`}>Not saved yet</span>}
      <span>{status.hint}{updated ? ` Last saved ${updated}.` : ""}</span>
    </p>
    <details className={panel} open={published != null || live.source === "built-in"}>
      <summary>What visitors see now: {live.heading}</summary>
      {live.fields.length > 0 ? <dl className={liveFields}>{live.fields.map((field, index) => <div key={`${field.label}-${index}`}><dt>{field.label}</dt><dd>{field.value.length > 300 ? `${field.value.slice(0, 300)}…` : field.value}</dd></div>)}</dl> : <p className="help">Visitors don’t see anything in this part of the page yet.</p>}
      {live.gap && <p className="help">{live.gap}</p>}
    </details>
    <form id={saveFormId} action={saveAction} onFocusCapture={(event) => { if (event.target instanceof HTMLElement) lastField.current = event.target; }}>
      <DestinationList />
      <input type="hidden" name="route" value={slot.route} /><input type="hidden" name="key" value={slot.key} />
      <input type="hidden" name="content" value={JSON.stringify(content)} />
      {slot.type === "hero" && !heroButtonsOpen && canEdit && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => setHeroButtonsOpen(true)}>+ Add Hero buttons</button>}
      {Object.entries(content).map(([name, value]) => {
        const id = `${slot.route}-${slot.key}-${name}`.replace(/[^a-z0-9-]/gi, "_");
        if (name === "mediaAssetId") {
          return <div key={name}><label htmlFor={id}>Photo</label>
            <small className={helpText}>Choose a photo you have already uploaded, or upload a new one below. Wide photos look best.</small>
            <select id={id} value={String(value ?? "")} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)}>
              <option value="">No image</option>
              {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}{asset.publishable ? "" : " — permission needed"}</option>)}
            </select>
            {selected?.media && <div className="relative my-2 aspect-video w-full max-w-64 overflow-hidden rounded-lg border border-(--line) bg-(--surface-soft)" data-testid="photo-preview">
              <Image src={selected.media.url} alt={selected.media.decorative ? "" : selected.media.alt} fill sizes="256px" className="object-cover" />
            </div>}
            {canEdit && <InlineMediaUpload idPrefix={id} onUploaded={(assetId) => setField(name, assetId)} />}
            {selected && !selected.publishable && <p role="alert" className={formStatusError}>This photo cannot go live until permission to show it has been recorded.</p>}
            {selected && !selected.publishable && canEdit && <ConsentPublish mediaId={selected.id} />}</div>;
        }
        if (typeof value === "string") {
          const long = name === "body" || name === "description" || name === "tagline";
          return <div key={name}><label htmlFor={id}>{fieldTitle(name)}</label>
            {fieldHelp[name] && <small className={helpText}>{fieldHelp[name]}</small>}
            {long ? <textarea id={id} rows={4} value={value} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)} />
              : <input id={id} value={value} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)} />}</div>;
        }
        if (name === "links" && Array.isArray(value)) return <LinkRows key={name} idPrefix={id} title="Menu links" links={value as LinkItem[]} canEdit={canEdit} max={8} onChange={(links) => setField(name, links)} />;
        if (name === "columns" && Array.isArray(value)) return <FooterColumnRows key={name} idPrefix={id} columns={value as FooterColumn[]} canEdit={canEdit} max={4} onChange={(columns) => setField(name, columns)} />;
        if (name === "items" && slot.type === "faq" && Array.isArray(value)) return <FaqRows key={name} idPrefix={id} items={value as FaqItem[]} canEdit={canEdit} max={30} onChange={(items) => setField(name, items)} />;
        if (name === "items" && slot.type === "media_gallery" && Array.isArray(value)) return <GalleryRows key={name} idPrefix={id} items={value as GalleryItem[]} assets={assets} canEdit={canEdit} max={12} consentAction={(mediaId) => <ConsentPublish mediaId={mediaId} />} onChange={(items) => setField(name, items)} />;
        if (slot.type === "hero" && (name === "primaryCta" || name === "secondaryCta")) {
          if (!heroButtonsOpen) return null;
          return <ButtonFields key={name} idPrefix={id} title={fieldTitle(name)} value={value as LinkItem} canEdit={canEdit} onChange={(next) => setField(name, next)} />;
        }
        if (value && typeof value === "object" && !Array.isArray(value) && "label" in value && "href" in value) return <ButtonFields key={name} idPrefix={id} title={fieldTitle(name)} value={value as LinkItem} canEdit={canEdit} onChange={(next) => setField(name, next)} />;
        return null;
      })}
      {!validation.success && <p role="alert" className={formStatusError}>Please check “{fieldTitle(String(validation.error.issues[0].path[0] ?? "content"))}”: {validation.error.issues[0].message}</p>}
            <Status state={saveState} success={sectionMessages.saved} />
    </form>

    {showPreview && <ResponsivePagePreview
      route={slot.route}
      pageTitle={pageTitle}
      activeSlot={slot}
      sections={previewSections}
      media={mediaMap}
      warning={blockedAssets.length ? "Preview warning: one or more selected images still need publication consent. They are withheld from this preview and cannot be published." : null}
      onClose={() => {
        setShowPreview(false);
        window.requestAnimationFrame(() => {
          lastField.current?.focus({ preventScroll: true });
          window.scrollTo({ top: scrollPosition.current, behavior: "instant" });
        });
      }}
      onPublish={() => {
        const form = document.getElementById(publishFormId);
        if (form instanceof HTMLFormElement) form.requestSubmit();
      }}
      publishDisabled={!canEdit || !sectionId || dirty || hasErrors || blockedAssets.length > 0 || publishPending}
      publishReason={publishReason}
    />}
    {canEdit && sectionId && <form id={publishFormId} action={publishAction}><input type="hidden" name="id" value={sectionId} /></form>}
    <div className={sectionEditor.actionBar} role="group" aria-label={`${slot.label} actions`}>
      <button type="button" className={buttonClass("outline", { small: true })} aria-expanded={showPreview} onClick={() => { scrollPosition.current = window.scrollY; setShowPreview(true); }}>Preview</button>
      {canEdit && <button className={buttonClass("primary", { small: true })} type="submit" form={saveFormId} disabled={savePending || hasErrors}>{savePending ? "Saving…" : "Save draft"}</button>}
      {canEdit && sectionId && <button className={buttonClass("gold", { small: true })} type="submit" form={publishFormId} name="publish" value="true" disabled={publishPending || blockedAssets.length > 0 || hasErrors || dirty}>{publishPending ? "Publishing…" : "Publish"}</button>}
    </div>
    {canEdit && dirty && <p className="help" role="status">Unsaved changes. Save your draft before publishing.</p>}
    {notice && <p role="status" className={formStatus}>{notice}</p>}
    {canEdit && (dirty || differsFromLive) && <div className="mt-2 flex flex-wrap gap-2">
      {dirty && <button type="button" className={buttonClass("outline", { small: true })} onClick={discard}>Discard unsaved changes</button>}
      {differsFromLive && <button type="button" className={buttonClass("outline", { small: true })} onClick={revertToLive}>Go back to the live version</button>}
    </div>}
    {blockedAssets.length > 0 && <p role="alert" className={formStatusError}>Publishing is paused: a photo here still needs permission recorded in Photos &amp; Media.</p>}
    <Status state={publishState} success={sectionMessages.published} />
    {canEdit && sectionId && published != null && <form action={publishAction} onSubmit={(event) => { if (!window.confirm("Take this part of the page off the website? Visitors will see the original text instead. You can publish it again later.")) event.preventDefault(); }}><input type="hidden" name="id" value={sectionId} />
      <button className={buttonClass("outline", { small: true })} name="publish" value="false" disabled={publishPending}>Take this off the website</button></form>}
    {canEdit && sectionId && <form action={orderAction}><input type="hidden" name="route" value={slot.route} />
      <button className={buttonClass("outline", { small: true })} name="order" value={moveUp ?? ""} disabled={!moveUp || orderPending} aria-label={`Move ${slot.label} up`}>↑ Move section up</button>
      <button className={buttonClass("outline", { small: true })} name="order" value={moveDown ?? ""} disabled={!moveDown || orderPending} aria-label={`Move ${slot.label} down`}>↓ Move section down</button>
      <Status state={orderState} /></form>}
    {sectionId && <details className={panel}>
      <summary>Earlier versions you can bring back ({history.length})</summary>
      {historyNote && <p className="help">{historyNote}</p>}
      {history.length === 0 ? <p className="help">No earlier versions yet. A copy is kept every time you publish, so you can always go back.</p> : <ol className={historyList}>
        {history.map((entry) => <li key={entry.id}>
          <p><strong><time dateTime={entry.created_at}>{new Date(entry.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC</time></strong> · {entry.actor ?? "Someone on the team"}{entry.isLive && <> · <span className={badge}>Live</span></>}</p>
          {entry.summary && <p className="help">{entry.summary}</p>}
          {canEdit && <form action={restoreAction}><input type="hidden" name="snapshot_id" value={entry.id} />
            <button className={buttonClass("outline", { small: true })} name="publish" value="false" disabled={restorePending}>Bring back as draft</button>
            <button className={buttonClass("gold", { small: true })} name="publish" value="true" disabled={restorePending}>Bring back and publish</button></form>}
        </li>)}
      </ol>}
      <Status state={restoreState} />
      <p className="help">“Bring back as draft” changes nothing for visitors. “Bring back and publish” checks photo permission first and stops if permission is missing. Every change is recorded.</p>
    </details>}
    {canEdit && !sectionId && <p className="help">Press Save draft first — then you can publish, see earlier versions and change the order.</p>}
  </article>;
}
