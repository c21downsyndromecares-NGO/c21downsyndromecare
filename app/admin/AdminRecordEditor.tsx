"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { InlineMediaUpload } from "./InlineMediaUpload";
import type { AdminField, AdminModule } from "@/lib/admin-cms";
import { archiveAdminRecord, deleteAdminRecord, moveAdminRecord, retryEmailJob, saveAdminRecord, updateAdminWorkflow, type AdminAuthState } from "./actions";

const initialState: AdminAuthState = {};

function localLagosDate(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function Field({ field, value, moduleId }: { field: AdminField; value: unknown; moduleId: string }) {
  const id = `${moduleId}-${field.name}`;
  const isCheckbox = field.type === "checkbox";
  let initial = value == null ? "" : String(value);
  if (field.type === "datetime-local") initial = localLagosDate(value);
  if (field.type === "json") {
    try { initial = JSON.stringify(typeof value === "string" ? JSON.parse(value) : value ?? {}, null, 2); }
    catch { initial = "{}"; }
  }
  if (value == null && field.name === "status") initial = "draft";
  if (value == null && field.name === "availability") initial = "enquiries_open";
  if (value == null && field.name === "enabled") initial = "true";
  if (value == null && field.name === "consent_required") initial = "true";
  return <div className="admin-field">
    {isCheckbox
      ? <label className="checkbox-row"><input type="checkbox" name={field.name} defaultChecked={value == null ? initial === "true" : Boolean(value)} />{field.label}</label>
      : <><label htmlFor={id}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
        {field.type === "media"
          ? <MediaField id={id} name={field.name} initial={initial} />
          : field.type === "textarea" || field.type === "json"
          ? <textarea id={id} name={field.name} defaultValue={initial} rows={field.type === "json" ? 8 : 5} required={field.required} maxLength={field.type === "json" ? 20000 : 20000} />
          : field.type === "select"
            ? <select id={id} name={field.name} defaultValue={initial} required={field.required}>{field.options?.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</select>
            : <input id={id} name={field.name} type={field.type ?? "text"} defaultValue={initial} required={field.required} min={field.type === "number" ? 0 : undefined} step={field.type === "number" ? 1 : undefined} maxLength={field.type === "number" ? undefined : 500} />}
        {field.help && <small>{field.help}</small>}</>}
  </div>;
}

export function AdminRecordEditor({ module, record }: { module: AdminModule; record?: Record<string, unknown> }) {
  const [state, action, pending] = useActionState(saveAdminRecord, initialState);
  return <form action={action} className="form-card admin-record-form">
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={typeof record?.id === "string" ? record.id : ""} />
    <h2>{record ? `Edit ${module.title.toLowerCase()}` : `Create ${module.title.toLowerCase()}`}</h2>
    {module.fields?.map((field) => <Field key={field.name} field={field} value={
      field.name === "amount_ngn" && typeof record?.amount_kobo === "number"
        ? record.amount_kobo / 100
        : record?.[field.name]
    } moduleId={module.id} />)}
    {state.error && <p className="form-status" role="alert">{state.error}</p>}
    {state.success && <p className="form-status" role="status">{state.success}</p>}
    <div className="button-row">
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
      <Link className="button button-outline" href={`/admin/${module.id}`}>Cancel</Link>
    </div>
  </form>;
}

export function AdminArchiveButton({ module, id }: { module: AdminModule; id: string }) {
  const [state, action, pending] = useActionState(archiveAdminRecord, initialState);
  return <form action={action}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" className="button button-outline" disabled={pending}>{pending ? "Archiving…" : "Archive"}</button>
    {state.error && <span role="alert" className="form-status">{state.error}</span>}
    {state.success && <span role="status" className="form-status">{state.success}</span>}
  </form>;
}

export function AdminWorkflowForm({ module, id, currentStatus }: { module: AdminModule; id: string; currentStatus: string }) {
  const [state, action, pending] = useActionState(updateAdminWorkflow, initialState);
  return <form action={action} className="admin-workflow-form">
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <label className="visually-hidden" htmlFor={`workflow-${id}`}>Review status</label>
    <select id={`workflow-${id}`} name="status" defaultValue={currentStatus}>{module.workflowStatuses?.map((status) => <option key={status} value={status}>{status}</option>)}</select>
    <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Update"}</button>
    {state.error && <span role="alert">{state.error}</span>}
    {state.success && <span role="status">{state.success}</span>}
  </form>;
}

export function AdminEmailRetryButton({ id, status, attempts, maxAttempts }: { id: string; status: string; attempts: number; maxAttempts: number }) {
  const [state, action, pending] = useActionState(retryEmailJob, initialState);
  const available = ["queued", "failed"].includes(status) && attempts < maxAttempts;
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className="button button-outline" disabled={!available || pending}>
      {pending ? "Retrying…" : "Retry"}
    </button>
    {state.error && <span role="alert" className="form-status">{state.error}</span>}
    {state.success && <span role="status" className="form-status">{state.success}</span>}
  </form>;
}

export function AdminDeleteButton({ module, id }: { module: AdminModule; id: string }) {
  const [state, action, pending] = useActionState(deleteAdminRecord, initialState);
  return <form action={action} onSubmit={(event) => { if (!window.confirm("Delete this record permanently?")) event.preventDefault(); }}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" className="button button-outline" disabled={pending}>{pending ? "Deleting…" : "Delete"}</button>
    {state.error && <span role="alert" className="form-status">{state.error}</span>}
    {state.success && <span role="status" className="form-status">{state.success}</span>}
  </form>;
}

export function AdminMoveButtons({ module, id, name }: { module: AdminModule; id: string; name: string }) {
  const [state, action, pending] = useActionState(moveAdminRecord, initialState);
  return <form action={action} className="admin-move-form">
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" name="direction" value="up" className="button button-outline" disabled={pending} aria-label={`Move ${name} up`}>Up</button>
    <button type="submit" name="direction" value="down" className="button button-outline" disabled={pending} aria-label={`Move ${name} down`}>Down</button>
    {state.error && <span role="alert" className="form-status">{state.error}</span>}
  </form>;
}

function MediaField({ id, name, initial }: { id: string; name: string; initial: string }) {
  const [value, setValue] = useState(initial);
  return <><input id={id} name={name} value={value} onChange={(event) => setValue(event.target.value)} placeholder="Media asset ID (filled in after upload)" />
    <InlineMediaUpload idPrefix={id} onUploaded={(assetId) => setValue(assetId)} /></>;
}
