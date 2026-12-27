"use client";

import { ConsentPublish } from "./ConsentPublish";
import { InlineMediaUpload } from "./InlineMediaUpload";
import { ButtonFields, DestinationList, FaqRows, FooterColumnRows, GalleryRows, LinkRows, type FaqItem, type FooterColumn, type GalleryItem, type LinkItem } from "./RepeaterFields";
import { useActionState, useMemo, useState } from "react";
import { SectionView, type SectionMedia } from "@/components/SectionView";
import type { LiveContent } from "@/lib/live-content";
import { getSlotSeed, parseSectionContent, sectionSchemas, type SectionContent, type SectionSlot } from "@/lib/cms-sections";
import {
  publishSectionAction, reorderSectionsAction, restoreSectionAction, saveSection, type SectionActionState,
} from "./section-actions";
import { buttonClass } from "@/lib/button-classes";
import { sectionEditor } from "@/lib/layout-classes";
import { formStatus, formStatusError } from "@/lib/ui-classes";
import { badge, badgeDraft, badgeLive } from "@/lib/page-classes";
import { adminMediaCard, historyList, liveFields, panel } from "@/lib/admin-classes";

export type AssetOption = { id: string; label: string; publishable: boolean; media: SectionMedia | null };
export type HistoryEntry = { id: string; created_at: string; reason: string; actor: string | null; isLive: boolean; summary: string };

const initial: SectionActionState = {};
const widths = [{ label: "Mobile 375", value: 375 }, { label: "Tablet 768", value: 768 }, { label: "Desktop 1280", value: 1280 }] as const;

const fieldTitles: Record<string, string> = {
  eyebrow: "Small heading above the title", title: "Title", description: "Description", heading: "Heading", body: "Text", tagline: "Tagline",
  ctaLabel: "Menu button text", ctaHref: "Menu button destination", primaryCta: "Main button", secondaryCta: "Second button",
  buttonLabel: "Button text", buttonHref: "Button destination", youtubeUrl: "YouTube link", caption: "Caption",
};
const fieldTitle = (name: string) => fieldTitles[name] ?? name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const badgeClass: Record<string, string> = { Live: badgeLive, "Draft changes": badgeDraft, "Built-in default": badge };

function Status({ state }: { state: SectionActionState }) {
  return <>
    {state.error && <p role="alert" className={formStatusError}>{state.error}</p>}
    {state.success && <p role="status" className={formStatus}>{state.success}</p>}
    {state.warning && <p role="alert" className={formStatusError}>{state.warning}</p>}
  </>;
}

export function SectionEditor({ slot, sectionId, draft, published, live, history, historyNote, assets, canEdit, moveUp, moveDown }: {
  slot: SectionSlot; sectionId: string | null; draft: unknown; published: unknown | null; live: LiveContent; history: HistoryEntry[]; historyNote: string | null;
  assets: AssetOption[]; canEdit: boolean; moveUp: string | null; moveDown: string | null;
}) {
  const initialContent = useMemo(() => (draft == null ? getSlotSeed(slot) : parseSectionContent(slot.type, draft).content) as Record<string, unknown>, [slot, draft]);
  const [content, setContent] = useState<Record<string, unknown>>(initialContent);
  const [showPreview, setShowPreview] = useState(false);
  const [width, setWidth] = useState<number>(375);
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
  const state = published != null
    ? (JSON.stringify(published) === JSON.stringify(content) ? "Live" : "Draft changes")
    : sectionId ? "Draft changes" : live.source === "built-in" ? "Built-in default" : "Not published yet";
  const saveFormId = `save-${slot.route}-${slot.key}`.replace(/[^a-z0-9-]/gi, "_");
  const publishFormId = `publish-${slot.route}-${slot.key}`.replace(/[^a-z0-9-]/gi, "_");
  const mediaMap = Object.fromEntries(assets.filter((asset) => asset.media).map((asset) => [asset.id, asset.media as SectionMedia]));
  const selected = typeof content.mediaAssetId === "string" ? assets.find((asset) => asset.id === content.mediaAssetId) : undefined;
  const mediaIds = JSON.stringify(content);
  const blockedAssets = assets.filter((asset) => !asset.publishable && mediaIds.includes(asset.id));

  const setField = (name: string, value: unknown) => setContent((current) => ({ ...current, [name]: value }));
  return <article className={`${adminMediaCard} ${sectionEditor.card}`} id={`section-${slot.key}`}>
    <h3>{slot.label}</h3>
    <details className={panel} open={published != null || live.source === "built-in"}>
      <summary>{live.heading}</summary>
      {live.fields.length > 0 ? <dl className={liveFields}>{live.fields.map((field, index) => <div key={`${field.label}-${index}`}><dt>{field.label}</dt><dd>{field.value.length > 300 ? `${field.value.slice(0, 300)}…` : field.value}</dd></div>)}</dl> : <p className="help">Visitors see nothing for this slot today.</p>}
      {live.gap && <p className="help">{live.gap}</p>}
    </details>
    <form id={saveFormId} action={saveAction}>
      <DestinationList />
      <input type="hidden" name="route" value={slot.route} /><input type="hidden" name="key" value={slot.key} />
      <input type="hidden" name="content" value={JSON.stringify(content)} />
      {slot.type === "hero" && !heroButtonsOpen && canEdit && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => setHeroButtonsOpen(true)}>+ Add Hero buttons</button>}
      {Object.entries(content).map(([name, value]) => {
        const id = `${slot.route}-${slot.key}-${name}`.replace(/[^a-z0-9-]/gi, "_");
        if (name === "mediaAssetId") {
          return <div key={name}><label htmlFor={id}>Picture (16:9)</label>
            <select id={id} value={String(value ?? "")} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)}>
              <option value="">No image</option>
              {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}{asset.publishable ? "" : " — consent required"}</option>)}
            </select>
            {canEdit && <InlineMediaUpload idPrefix={id} onUploaded={(assetId) => setField(name, assetId)} />}
            {selected && !selected.publishable && <p role="alert" className={formStatusError}>This image cannot be published until verified consent is recorded.</p>}
            {selected && !selected.publishable && canEdit && <ConsentPublish mediaId={selected.id} />}</div>;
        }
        if (typeof value === "string") {
          const long = name === "body" || name === "description" || name === "tagline";
          return <div key={name}><label htmlFor={id}>{fieldTitle(name)}</label>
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
      {!validation.success && <p role="alert" className={formStatusError}>{validation.error.issues[0].path.join(".") || "content"}: {validation.error.issues[0].message}</p>}
            <Status state={saveState} />
    </form>

    {showPreview && <div className={sectionEditor.preview} id={`${saveFormId}-preview`} aria-label="Preview of your changes">
      <div className={sectionEditor.previewControls} role="group" aria-label="Preview width">
        {widths.map((option) => <button type="button" key={option.value} className={buttonClass("outline", { small: true })} aria-pressed={width === option.value} onClick={() => setWidth(option.value)}>{option.label}</button>)}
      </div>
      <div className={sectionEditor.previewFrame}><div className={sectionEditor.previewPage} style={{ width: Math.min(width, 1280), maxWidth: "100%" }}>
        {validation.success ? <SectionView type={slot.type} content={content as SectionContent} media={mediaMap} /> : <p className="empty-state">Fix the highlighted fields to preview.</p>}
      </div></div>
    </div>}
    {canEdit && sectionId && <form id={publishFormId} action={publishAction}><input type="hidden" name="id" value={sectionId} /></form>}
    <div className={sectionEditor.actionBar} role="group" aria-label={`${slot.label} actions`}>
      <span className={badgeClass[state] ?? badge}>{state}</span>
      <button type="button" className={buttonClass("outline", { small: true })} aria-expanded={showPreview} aria-controls={`${saveFormId}-preview`} onClick={() => setShowPreview(!showPreview)}>{showPreview ? "Hide preview" : "Preview"}</button>
      {canEdit && <button className={buttonClass("primary", { small: true })} type="submit" form={saveFormId} disabled={savePending || hasErrors}>{savePending ? "Saving…" : "Save draft"}</button>}
      {canEdit && sectionId && <button className={buttonClass("gold", { small: true })} type="submit" form={publishFormId} name="publish" value="true" disabled={publishPending || blockedAssets.length > 0 || hasErrors}>{publishPending ? "Publishing…" : "Publish"}</button>}
    </div>
    {blockedAssets.length > 0 && <p role="alert" className={formStatusError}>Publishing is paused: a picture here still needs consent recorded in Media &amp; Consent.</p>}
    <Status state={publishState} />
    {canEdit && sectionId && published != null && <form action={publishAction}><input type="hidden" name="id" value={sectionId} />
      <button className={buttonClass("outline", { small: true })} name="publish" value="false" disabled={publishPending}>Take offline (unpublish)</button></form>}
    {canEdit && sectionId && <form action={orderAction}><input type="hidden" name="route" value={slot.route} />
      <button className={buttonClass("outline", { small: true })} name="order" value={moveUp ?? ""} disabled={!moveUp || orderPending} aria-label={`Move ${slot.label} up`}>↑ Move section up</button>
      <button className={buttonClass("outline", { small: true })} name="order" value={moveDown ?? ""} disabled={!moveDown || orderPending} aria-label={`Move ${slot.label} down`}>↓ Move section down</button>
      <Status state={orderState} /></form>}
    {sectionId && <details className={panel}>
      <summary>Earlier versions ({history.length})</summary>
      {historyNote && <p className="help">{historyNote}</p>}
      {history.length === 0 ? <p className="help">No published revisions yet. A snapshot is stored each time this section is published.</p> : <ol className={historyList}>
        {history.map((entry) => <li key={entry.id}>
          <p><strong><time dateTime={entry.created_at}>{new Date(entry.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC</time></strong> · {entry.actor ?? "Unknown actor"}{entry.isLive && <> · <span className={badge}>Live</span></>}</p>
          {entry.summary && <p className="help">{entry.summary}</p>}
          {canEdit && <form action={restoreAction}><input type="hidden" name="snapshot_id" value={entry.id} />
            <button className={buttonClass("outline", { small: true })} name="publish" value="false" disabled={restorePending}>Bring back as draft</button>
            <button className={buttonClass("gold", { small: true })} name="publish" value="true" disabled={restorePending}>Bring back and publish</button></form>}
        </li>)}
      </ol>}
      <Status state={restoreState} />
      <p className="help">Restoring to draft changes nothing public. Bring back and publish re-checks image consent and is refused if consent is missing or withdrawn. Every restore is recorded in the audit log.</p>
    </details>}
    {canEdit && !sectionId && <p className="help">Save a draft first — then you can publish, see earlier versions and reorder.</p>}
  </article>;
}
