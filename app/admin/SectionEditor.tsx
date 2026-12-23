"use client";

import { InlineMediaUpload } from "./InlineMediaUpload";
import { useActionState, useMemo, useState } from "react";
import { SectionView, type SectionMedia } from "@/components/SectionView";
import type { LiveContent } from "@/lib/live-content";
import { getSlotSeed, parseSectionContent, sectionSchemas, type SectionContent, type SectionSlot } from "@/lib/cms-sections";
import {
  publishSectionAction, reorderSectionsAction, restoreSectionAction, saveSection, type SectionActionState,
} from "./section-actions";

export type AssetOption = { id: string; label: string; publishable: boolean; media: SectionMedia | null };
export type HistoryEntry = { id: string; created_at: string; reason: string; actor: string | null; isLive: boolean; summary: string };

const initial: SectionActionState = {};
const widths = [{ label: "Mobile 375", value: 375 }, { label: "Tablet 768", value: 768 }, { label: "Desktop 1280", value: 1280 }] as const;

function Status({ state }: { state: SectionActionState }) {
  return <>
    {state.error && <p role="alert" className="form-status">{state.error}</p>}
    {state.success && <p role="status" className="form-status">{state.success}</p>}
    {state.warning && <p role="alert" className="form-status">{state.warning}</p>}
  </>;
}

export function SectionEditor({ slot, sectionId, draft, published, live, history, historyNote, assets, canEdit, moveUp, moveDown }: {
  slot: SectionSlot; sectionId: string | null; draft: unknown; published: unknown | null; live: LiveContent; history: HistoryEntry[]; historyNote: string | null;
  assets: AssetOption[]; canEdit: boolean; moveUp: string | null; moveDown: string | null;
}) {
  const initialContent = useMemo(() => (draft == null ? getSlotSeed(slot) : parseSectionContent(slot.type, draft).content) as Record<string, unknown>, [slot, draft]);
  const [content, setContent] = useState<Record<string, unknown>>(initialContent);
  const [jsonErrors, setJsonErrors] = useState<Record<string, string>>({});
  const [width, setWidth] = useState<number>(375);
  const [saveState, saveAction, savePending] = useActionState(saveSection, initial);
  const [publishState, publishAction, publishPending] = useActionState(publishSectionAction, initial);
  const [restoreState, restoreAction, restorePending] = useActionState(restoreSectionAction, initial);
  const [orderState, orderAction, orderPending] = useActionState(reorderSectionsAction, initial);

  const validation = sectionSchemas[slot.type].safeParse(content);
  const hasErrors = Object.keys(jsonErrors).length > 0 || !validation.success;
  const state = published == null ? "Draft only" : JSON.stringify(published) === JSON.stringify(content) ? "Published" : "Published · unpublished changes";
  const mediaMap = Object.fromEntries(assets.filter((asset) => asset.media).map((asset) => [asset.id, asset.media as SectionMedia]));
  const selected = typeof content.mediaAssetId === "string" ? assets.find((asset) => asset.id === content.mediaAssetId) : undefined;
  const mediaIds = JSON.stringify(content);
  const blockedAssets = assets.filter((asset) => !asset.publishable && mediaIds.includes(asset.id));

  const setField = (name: string, value: unknown) => setContent((current) => ({ ...current, [name]: value }));
  const setJsonField = (name: string, raw: string) => {
    try {
      setField(name, JSON.parse(raw));
      setJsonErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== name)));
    } catch { setJsonErrors((current) => ({ ...current, [name]: "Enter valid JSON." })); }
  };

  return <article className="admin-media-card section-card" id={`section-${slot.key}`}>
    <h3>{slot.label} <small>({slot.type.replace("_", " ")})</small></h3>
    <p><span className="badge">{state}</span></p>
    <details className="live-panel" open={published != null || live.source === "built-in"}>
      <summary>{live.heading}</summary>
      {live.fields.length > 0 ? <dl className="live-fields">{live.fields.map((field, index) => <div key={`${field.label}-${index}`}><dt>{field.label}</dt><dd>{field.value.length > 300 ? `${field.value.slice(0, 300)}…` : field.value}</dd></div>)}</dl> : <p className="help">Visitors see nothing for this slot today.</p>}
      {live.gap && <p className="help">{live.gap}</p>}
    </details>
    <form action={saveAction}>
      <input type="hidden" name="route" value={slot.route} /><input type="hidden" name="key" value={slot.key} />
      <input type="hidden" name="content" value={JSON.stringify(content)} />
      {Object.entries(content).map(([name, value]) => {
        const id = `${slot.route}-${slot.key}-${name}`.replace(/[^a-z0-9-]/gi, "_");
        if (name === "mediaAssetId") {
          return <div key={name}><label htmlFor={id}>Media slot (16:9)</label>
            <select id={id} value={String(value ?? "")} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)}>
              <option value="">No image</option>
              {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}{asset.publishable ? "" : " — consent required"}</option>)}
            </select>
            {canEdit && <InlineMediaUpload idPrefix={id} onUploaded={(assetId) => setField(name, assetId)} />}
            {selected && !selected.publishable && <p role="alert" className="form-status">This image cannot be published until verified consent is recorded in the media library.</p>}</div>;
        }
        if (typeof value === "string") {
          const long = name === "body" || name === "description" || name === "tagline";
          return <div key={name}><label htmlFor={id}>{name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}</label>
            {long ? <textarea id={id} rows={4} value={value} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)} />
              : <input id={id} value={value} disabled={!canEdit} onChange={(event) => setField(name, event.target.value)} />}</div>;
        }
        return <div key={name}><label htmlFor={id}>{name} (JSON)</label>
          <textarea id={id} rows={6} defaultValue={JSON.stringify(value, null, 2)} disabled={!canEdit} onChange={(event) => setJsonField(name, event.target.value)} />
          {jsonErrors[name] && <p role="alert" className="form-status">{jsonErrors[name]}</p>}
          {name === "items" && slot.type === "media_gallery" && <p className="help">Each item needs a mediaAssetId from the media library: {assets.slice(0, 5).map((asset) => asset.id).join(", ")}{assets.length > 5 ? "…" : ""}</p>}</div>;
      })}
      {!validation.success && <p role="alert" className="form-status">{validation.error.issues[0].path.join(".") || "content"}: {validation.error.issues[0].message}</p>}
      {canEdit && <button className="button button-primary" type="submit" disabled={savePending || hasErrors}>{savePending ? "Saving…" : "Save draft"}</button>}
      <Status state={saveState} />
    </form>

    <div className="section-preview" aria-label="Live responsive preview">
      <div className="section-preview-controls" role="group" aria-label="Preview width">
        {widths.map((option) => <button type="button" key={option.value} className="button button-outline button-small" aria-pressed={width === option.value} onClick={() => setWidth(option.value)}>{option.label}</button>)}
      </div>
      <div className="section-preview-frame"><div style={{ width: Math.min(width, 1280), maxWidth: "100%" }}>
        {validation.success ? <SectionView type={slot.type} content={content as SectionContent} media={mediaMap} /> : <p className="empty-state">Fix the highlighted fields to preview.</p>}
      </div></div>
    </div>

    {canEdit && sectionId && <div className="section-actions">
      <form action={publishAction}><input type="hidden" name="id" value={sectionId} />
        <button className="button button-gold button-small" name="publish" value="true" disabled={publishPending || blockedAssets.length > 0}>Publish</button>
        {published != null && <button className="button button-outline button-small" name="publish" value="false" disabled={publishPending}>Unpublish</button>}
        {blockedAssets.length > 0 && <p className="help">Publishing is blocked: an image lacks verified consent.</p>}
        <Status state={publishState} /></form>
      <form action={orderAction}><input type="hidden" name="route" value={slot.route} />
        <button className="button button-outline button-small" name="order" value={moveUp ?? ""} disabled={!moveUp || orderPending} aria-label={`Move ${slot.label} up`}>↑ Up</button>
        <button className="button button-outline button-small" name="order" value={moveDown ?? ""} disabled={!moveDown || orderPending} aria-label={`Move ${slot.label} down`}>↓ Down</button>
        <Status state={orderState} /></form>
    </div>}
    {sectionId && <details className="history-panel">
      <summary>Revision history ({history.length})</summary>
      {historyNote && <p className="help">{historyNote}</p>}
      {history.length === 0 ? <p className="help">No published revisions yet. A snapshot is stored each time this section is published.</p> : <ol className="history-list">
        {history.map((entry) => <li key={entry.id}>
          <p><strong><time dateTime={entry.created_at}>{new Date(entry.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC</time></strong> · {entry.actor ?? "Unknown actor"}{entry.isLive && <> · <span className="badge">Live</span></>}</p>
          {entry.summary && <p className="help">{entry.summary}</p>}
          {canEdit && <form action={restoreAction}><input type="hidden" name="snapshot_id" value={entry.id} />
            <button className="button button-outline button-small" name="publish" value="false" disabled={restorePending}>Restore as draft</button>
            <button className="button button-gold button-small" name="publish" value="true" disabled={restorePending}>Restore and publish</button></form>}
        </li>)}
      </ol>}
      <Status state={restoreState} />
      <p className="help">Restoring to draft changes nothing public. Restore and publish re-checks image consent and is refused if consent is missing or withdrawn. Every restore is recorded in the audit log.</p>
    </details>}
    {canEdit && !sectionId && <p className="help">Save a draft to enable publishing, revision history and reordering.</p>}
  </article>;
}
