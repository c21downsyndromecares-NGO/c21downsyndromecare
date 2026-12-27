"use client";

import { useState, type ReactNode } from "react";
import { pageLabels } from "@/lib/admin-nav";
import { publicRoutes } from "@/lib/cms-sections";
import { addItem, moveItem, removeItem, updateItem } from "@/lib/repeater";
import { buttonClass } from "@/lib/button-classes";
import { formStatusError } from "@/lib/ui-classes";
import { repeater, repeaterActions, repeaterFields, repeaterRow } from "@/lib/admin-classes";

export type LinkItem = { label: string; href: string };
export type FaqItem = { question: string; answer: string };
export type FooterColumn = { heading: string; links: LinkItem[] };
export type GalleryItem = { mediaAssetId: string; caption: string };
export type RepeaterAsset = { id: string; label: string; publishable: boolean };

const datalistId = "admin-page-destinations";

export function DestinationList() {
  return <datalist id={datalistId}>{publicRoutes.map((route) => <option key={route} value={route}>{pageLabels[route]}</option>)}</datalist>;
}

function Row({ label, index, count, canEdit, onMove, onRemove, children }: { label: string; index: number; count: number; canEdit: boolean; onMove: (delta: -1 | 1) => void; onRemove: () => void; children: ReactNode }) {
  return <li className={repeaterRow}>
    <div className={repeaterFields}>{children}</div>
    {canEdit && <div className={repeaterActions} role="group" aria-label={`${label} ${index + 1} actions`}>
      <button type="button" className={buttonClass("outline", { small: true })} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move ${label} ${index + 1} up`}>↑ Move up</button>
      <button type="button" className={buttonClass("outline", { small: true })} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${label} ${index + 1} down`}>↓ Move down</button>
      <button type="button" className={buttonClass("outline", { small: true })} onClick={onRemove} aria-label={`Remove ${label} ${index + 1}`}>Remove</button>
    </div>}
  </li>;
}

export function LinkRows({ idPrefix, title, itemName = "link", links, onChange, canEdit, max }: { idPrefix: string; title: string; itemName?: string; links: LinkItem[]; onChange: (links: LinkItem[]) => void; canEdit: boolean; max: number }) {
  return <fieldset className={repeater}><legend>{title}</legend>
    {links.length === 0 && <p className="help">No {itemName}s yet.</p>}
    <ol>{links.map((link, index) => <Row key={index} label={itemName} index={index} count={links.length} canEdit={canEdit} onMove={(delta) => onChange(moveItem(links, index, delta))} onRemove={() => onChange(removeItem(links, index))}>
      <label htmlFor={`${idPrefix}-${index}-label`}>Label</label>
      <input id={`${idPrefix}-${index}-label`} value={link.label} maxLength={60} disabled={!canEdit} onChange={(event) => onChange(updateItem(links, index, { label: event.target.value }))} />
      <label htmlFor={`${idPrefix}-${index}-href`}>Destination page or web address</label>
      <input id={`${idPrefix}-${index}-href`} list={datalistId} value={link.href} maxLength={300} placeholder="/about or https://…" disabled={!canEdit} onChange={(event) => onChange(updateItem(links, index, { href: event.target.value }))} />
    </Row>)}</ol>
    {canEdit && links.length < max && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => onChange(addItem(links, { label: "", href: "" }, max))}>+ Add {itemName}</button>}
  </fieldset>;
}

export function FaqRows({ idPrefix, items, onChange, canEdit, max }: { idPrefix: string; items: FaqItem[]; onChange: (items: FaqItem[]) => void; canEdit: boolean; max: number }) {
  return <fieldset className={repeater}><legend>Questions and answers</legend>
    {items.length === 0 && <p className="help">No questions yet.</p>}
    <ol>{items.map((item, index) => <Row key={index} label="question" index={index} count={items.length} canEdit={canEdit} onMove={(delta) => onChange(moveItem(items, index, delta))} onRemove={() => onChange(removeItem(items, index))}>
      <label htmlFor={`${idPrefix}-${index}-q`}>Question</label>
      <input id={`${idPrefix}-${index}-q`} value={item.question} maxLength={250} disabled={!canEdit} onChange={(event) => onChange(updateItem(items, index, { question: event.target.value }))} />
      <label htmlFor={`${idPrefix}-${index}-a`}>Answer</label>
      <textarea id={`${idPrefix}-${index}-a`} rows={3} value={item.answer} maxLength={1000} disabled={!canEdit} onChange={(event) => onChange(updateItem(items, index, { answer: event.target.value }))} />
    </Row>)}</ol>
    {canEdit && items.length < max && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => onChange(addItem(items, { question: "", answer: "" }, max))}>+ Add question</button>}
  </fieldset>;
}

export function FooterColumnRows({ idPrefix, columns, onChange, canEdit, max }: { idPrefix: string; columns: FooterColumn[]; onChange: (columns: FooterColumn[]) => void; canEdit: boolean; max: number }) {
  return <fieldset className={repeater}><legend>Footer columns</legend>
    {columns.length === 0 && <p className="help">No columns yet.</p>}
    <ol>{columns.map((column, index) => <Row key={index} label="column" index={index} count={columns.length} canEdit={canEdit} onMove={(delta) => onChange(moveItem(columns, index, delta))} onRemove={() => onChange(removeItem(columns, index))}>
      <label htmlFor={`${idPrefix}-${index}-heading`}>Column heading</label>
      <input id={`${idPrefix}-${index}-heading`} value={column.heading} maxLength={60} disabled={!canEdit} onChange={(event) => onChange(updateItem(columns, index, { heading: event.target.value }))} />
      <LinkRows idPrefix={`${idPrefix}-${index}`} title="Links in this column" links={column.links} canEdit={canEdit} max={8} onChange={(links) => onChange(updateItem(columns, index, { links }))} />
    </Row>)}</ol>
    {canEdit && columns.length < max && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => onChange(addItem(columns, { heading: "", links: [] }, max))}>+ Add column</button>}
  </fieldset>;
}

export function GalleryRows({ idPrefix, items, assets, onChange, canEdit, max, consentAction }: { idPrefix: string; items: GalleryItem[]; assets: RepeaterAsset[]; onChange: (items: GalleryItem[]) => void; canEdit: boolean; max: number; consentAction?: (mediaId: string) => React.ReactNode }) {
  return <fieldset className={repeater}><legend>Gallery images</legend>
    {items.length === 0 && <p className="help">No images yet. Upload images in Media &amp; Consent, then add them here.</p>}
    <ol>{items.map((item, index) => {
      const asset = assets.find((candidate) => candidate.id === item.mediaAssetId);
      return <Row key={index} label="image" index={index} count={items.length} canEdit={canEdit} onMove={(delta) => onChange(moveItem(items, index, delta))} onRemove={() => onChange(removeItem(items, index))}>
        <label htmlFor={`${idPrefix}-${index}-image`}>Image</label>
        <select id={`${idPrefix}-${index}-image`} value={item.mediaAssetId} disabled={!canEdit} onChange={(event) => onChange(updateItem(items, index, { mediaAssetId: event.target.value }))}>
          <option value="">Choose an image…</option>
          {assets.map((option) => <option key={option.id} value={option.id}>{option.label}{option.publishable ? "" : " — consent needed"}</option>)}
        </select>
        {asset && !asset.publishable && <p role="alert" className={formStatusError}>This image can’t go live until consent is recorded.</p>}
        {asset && !asset.publishable && canEdit && consentAction?.(asset.id)}
        <label htmlFor={`${idPrefix}-${index}-caption`}>Caption</label>
        <input id={`${idPrefix}-${index}-caption`} value={item.caption} maxLength={300} disabled={!canEdit} onChange={(event) => onChange(updateItem(items, index, { caption: event.target.value }))} />
      </Row>;
    })}</ol>
    {canEdit && items.length < max && <button type="button" className={buttonClass("outline", { small: true })} disabled={assets.length === 0} onClick={() => onChange(addItem(items, { mediaAssetId: assets[0]?.id ?? "", caption: "" }, max))}>+ Add image</button>}
  </fieldset>;
}

export function ButtonFields({ idPrefix, title, value, onChange, canEdit }: { idPrefix: string; title: string; value: LinkItem; onChange: (value: LinkItem) => void; canEdit: boolean }) {
  const [open, setOpen] = useState(Boolean(value.label || value.href));
  if (!open) return <fieldset className={repeater}>
    {canEdit && <button type="button" className={buttonClass("outline", { small: true })} onClick={() => setOpen(true)}>+ Add Hero buttons</button>}
  </fieldset>;
  return <fieldset className={repeater}><legend>{title}</legend>
    <label htmlFor={`${idPrefix}-label`}>Button text</label>
    <input id={`${idPrefix}-label`} value={value.label} maxLength={60} disabled={!canEdit} onChange={(event) => onChange({ ...value, label: event.target.value })} />
    <label htmlFor={`${idPrefix}-href`}>Destination page or web address</label>
    <input id={`${idPrefix}-href`} list={datalistId} value={value.href} maxLength={300} placeholder="/about or https://…" disabled={!canEdit} onChange={(event) => onChange({ ...value, href: event.target.value })} />
  </fieldset>;
}
