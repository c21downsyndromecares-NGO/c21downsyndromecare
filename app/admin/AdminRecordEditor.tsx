"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { slugify } from "@/lib/admin-ux";
import { FormErrorBanner } from "../components/FormErrorBanner";
import { networkMessage } from "../lib/action-result";
import { localSaveProblem } from "../lib/admin-form-checks";
import { InlineMediaUpload, type UploadHandle } from "./InlineMediaUpload";
import type { CompressionKind } from "../lib/image-compression";
import type { AdminField, AdminModule } from "@/lib/admin-cms";
import { archiveAdminRecord, deleteAdminRecord, moveAdminRecord, retryEmailJob, saveAdminRecord, updateAdminWorkflow, type AdminAuthState } from "./actions";
import { buttonClass, buttonRowClass } from "@/lib/button-classes";
import { checkboxRow, formCard, formStatus, formStatusError } from "@/lib/ui-classes";
import { adminField, adminMoveForm, adminRecordForm, adminWorkflowForm, repeater, repeaterActions, repeaterFields, repeaterRow } from "@/lib/admin-classes";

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

const optionLabels: Record<string, string> = {
  draft: "Draft — not on the website", review: "Ready for review", published: "Published — live on the website", archived: "Archived — hidden",
};

// The web address is made from the title automatically; editors only see it if they choose "Edit web link".
function SlugField({ id, label, initial, moduleId }: { id: string; label: string; initial: string; moduleId: string }) {
  const [slug, setSlug] = useState(initial);
  const [editing, setEditing] = useState(false);
  const touched = useRef(initial !== "");
  const base = `/${moduleId === "pages" ? "" : `${moduleId}/`}`;
  useEffect(() => {
    const title = document.getElementById(`${moduleId}-title`);
    if (!title) return;
    const sync = () => { if (!touched.current) setSlug(slugify((title as HTMLInputElement).value)); };
    sync();
    title.addEventListener("input", sync);
    return () => title.removeEventListener("input", sync);
  }, [moduleId]);
  return <div className={adminField}>
    <input type="hidden" name="slug" value={slug} />
    {editing
      ? <><label htmlFor={id}>{label}</label>
        <input id={id} value={slug} maxLength={80} onChange={(event) => { touched.current = true; setSlug(slugify(event.target.value)); }} aria-describedby={`${id}-help`} />
        <small id={`${id}-help`}>Lowercase letters, numbers and hyphens only. Changing the link of something already published breaks old links people may have saved.</small></>
      : <p className="m-0 text-[.95rem]"><strong>Web link:</strong> <span className="[overflow-wrap:anywhere]">{slug ? `${base}${slug}` : "made automatically from the title"}</span>{" "}
        <button type="button" className={buttonClass("outline", { small: true })} onClick={() => setEditing(true)}>Edit web link</button></p>}
  </div>;
}

function Field({ field, value, moduleId, onHandle }: { field: AdminField; value: unknown; moduleId: string; onHandle?: (handle: UploadHandle) => void }) {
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
  if (field.name === "slug") return <SlugField id={id} label={field.label} initial={initial} moduleId={moduleId} />;
  return <div className={adminField}>
    {isCheckbox
      ? <label className={checkboxRow}><input type="checkbox" name={field.name} defaultChecked={value == null ? initial === "true" : Boolean(value)} />{field.label}</label>
      : <><label htmlFor={id}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
        {field.type === "media"
          ? <MediaField id={id} name={field.name} initial={initial} kind={moduleId === "volunteer-profiles" ? "portrait" : "editorial"} onHandle={onHandle} altFallback={moduleId === "volunteer-profiles" ? () => { const name = (document.getElementById("volunteer-profiles-name") as HTMLInputElement | null)?.value.trim(); return name ? `Portrait of ${name}` : ""; } : undefined} />
          : field.type === "json"
          ? <SettingPairsField id={id} name={field.name} initial={initial} />
          : field.type === "textarea"
          ? <textarea id={id} name={field.name} defaultValue={initial} rows={5} required={field.required} maxLength={20000} />
          : field.type === "select"
            ? <select id={id} name={field.name} defaultValue={initial} required={field.required}>{field.options?.map((option) => <option key={option} value={option}>{optionLabels[option] ?? option.replaceAll("_", " ")}</option>)}</select>
            : <input id={id} name={field.name} type={field.type ?? "text"} defaultValue={initial} required={field.required} min={field.type === "number" ? 0 : undefined} step={field.type === "number" ? 1 : undefined} maxLength={field.type === "number" ? undefined : 500} />}
        {field.help && <small>{field.help}</small>}</>}
  </div>;
}

export function AdminRecordEditor({ module, record }: { module: AdminModule; record?: Record<string, unknown> }) {
  const [state, action, pending] = useActionState(async (previous: AdminAuthState, data: FormData): Promise<AdminAuthState> => {
    try { return await saveAdminRecord(previous, data); }
    catch { return { ok: false, error: networkMessage, attempt: (previous.attempt ?? 0) + 1 }; }
  }, initialState);
  const [clientError, setClientError] = useState("");
  const uploader = useRef<UploadHandle | null>(null);
  const setHandle = useCallback((handle: UploadHandle) => { uploader.current = handle; }, []);
  const uploaded = useRef(false);
  const checkBeforeSave = (event: React.FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const hasFile = uploader.current?.hasFile() ?? false;
    const problem = localSaveProblem(module.id, new FormData(form), hasFile);
    setClientError(problem ?? "");
    if (problem) return event.preventDefault();
    if (!hasFile || uploaded.current) { uploaded.current = false; return; }
    // Upload the chosen photo first, then submit again with its media asset ID filled in.
    event.preventDefault();
    void uploader.current!.upload().then((assetId) => {
      if (!assetId) { setClientError("The photo could not be uploaded, so nothing was saved. See the message under the photo field."); return; }
      uploaded.current = true;
      setTimeout(() => form.requestSubmit(), 0);
    });
  };
  // After a failed save, remount with the submitted values so React's form reset does not wipe the editor's input.
  const kept = state.ok === false ? state.fields : undefined;
  return <form key={state.ok === false ? `retry-${state.attempt}` : "form"} action={action} onSubmit={checkBeforeSave} className={`${formCard} ${adminRecordForm}`}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={typeof record?.id === "string" ? record.id : ""} />
    <h2>{record ? `Edit ${module.title.toLowerCase()}` : `Create ${module.title.toLowerCase()}`}</h2>
    {module.fields?.map((field) => <Field key={field.name} field={field} value={
      kept ? (field.type === "checkbox" ? kept[field.name] === "on" : kept[field.name] ?? "") :
      field.name === "amount_ngn" && typeof record?.amount_kobo === "number"
        ? record.amount_kobo / 100
        : record?.[field.name]
    } moduleId={module.id} onHandle={setHandle} />)}
    <FormErrorBanner error={clientError || state.error} />
    {state.success && <p className={formStatus} role="status">{state.success}</p>}
    <div className={buttonRowClass}>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
      <Link className={buttonClass("outline")} href={`/admin/${module.id}`}>Cancel</Link>
    </div>
  </form>;
}

export function AdminArchiveButton({ module, id }: { module: AdminModule; id: string }) {
  const [state, action, pending] = useActionState(archiveAdminRecord, initialState);
  return <form action={action}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" className={buttonClass("outline")} disabled={pending}>{pending ? "Archiving…" : "Archive"}</button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
    {state.success && <span role="status" className={formStatus}>{state.success}</span>}
  </form>;
}

export function AdminWorkflowForm({ module, id, currentStatus }: { module: AdminModule; id: string; currentStatus: string }) {
  const [state, action, pending] = useActionState(updateAdminWorkflow, initialState);
  return <form action={action} className={adminWorkflowForm}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <label className="visually-hidden" htmlFor={`workflow-${id}`}>Review status</label>
    <select id={`workflow-${id}`} name="status" defaultValue={currentStatus}>{module.workflowStatuses?.map((status) => <option key={status} value={status}>{status}</option>)}</select>
    <button className={buttonClass("primary", { extra: "min-h-9! px-3! py-[7px]!" })} type="submit" disabled={pending}>{pending ? "Saving…" : "Update"}</button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
    {state.success && <span role="status">{state.success}</span>}
  </form>;
}

export function AdminEmailRetryButton({ id, status, attempts, maxAttempts }: { id: string; status: string; attempts: number; maxAttempts: number }) {
  const [state, action, pending] = useActionState(retryEmailJob, initialState);
  const available = ["queued", "failed"].includes(status) && attempts < maxAttempts;
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className={buttonClass("outline")} disabled={!available || pending}>
      {pending ? "Retrying…" : "Retry"}
    </button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
    {state.success && <span role="status" className={formStatus}>{state.success}</span>}
  </form>;
}

export function AdminDeleteButton({ module, id }: { module: AdminModule; id: string }) {
  const [state, action, pending] = useActionState(deleteAdminRecord, initialState);
  return <form action={action} onSubmit={(event) => { if (!window.confirm("Delete this entry for good? This cannot be undone.")) event.preventDefault(); }}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" className={buttonClass("outline")} disabled={pending}>{pending ? "Deleting…" : "Delete"}</button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
    {state.success && <span role="status" className={formStatus}>{state.success}</span>}
  </form>;
}

export function AdminMoveButtons({ module, id, name }: { module: AdminModule; id: string; name: string }) {
  const [state, action, pending] = useActionState(moveAdminRecord, initialState);
  return <form action={action} className={adminMoveForm}>
    <input type="hidden" name="_module" value={module.id} />
    <input type="hidden" name="_id" value={id} />
    <button type="submit" name="direction" value="up" className={buttonClass("outline")} disabled={pending} aria-label={`Move ${name} up`}>Up</button>
    <button type="submit" name="direction" value="down" className={buttonClass("outline")} disabled={pending} aria-label={`Move ${name} down`}>Down</button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
  </form>;
}

function MediaField({ id, name, initial, kind, onHandle, altFallback }: { id: string; name: string; initial: string; kind: CompressionKind; onHandle?: (handle: UploadHandle) => void; altFallback?: () => string }) {
  const [value, setValue] = useState(initial);
  return <><input type="hidden" id={id} name={name} value={value} />
    <p className="m-0 text-[.95rem]" role="status">{value ? "✓ A photo is already chosen. Upload a new one below to replace it." : "No photo chosen yet."}</p>
    <InlineMediaUpload idPrefix={id} kind={kind} onHandle={onHandle} altFallback={altFallback} onUploaded={(assetId) => setValue(assetId)} /></>;
}

type Pair = { key: string; value: string };

// Flat settings are edited as name/value rows and serialised back to the same JSON object; the editor never shows JSON syntax.
function SettingPairsField({ id, name, initial }: { id: string; name: string; initial: string }) {
  const parsed = (() => { try { return JSON.parse(initial) as Record<string, unknown>; } catch { return {}; } })();
  const flat = Object.values(parsed).every((value) => ["string", "number", "boolean"].includes(typeof value));
  const [pairs, setPairs] = useState<Pair[]>(() => Object.entries(parsed).map(([key, value]) => ({ key, value: String(value) })));
  const types = Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, typeof value]));
  const serialise = () => JSON.stringify(Object.fromEntries(pairs.filter((pair) => pair.key.trim()).map((pair) => {
    const type = types[pair.key];
    const value = type === "number" && pair.value.trim() !== "" && !Number.isNaN(Number(pair.value)) ? Number(pair.value)
      : type === "boolean" && ["true", "false"].includes(pair.value) ? pair.value === "true" : pair.value;
    return [pair.key.trim(), value];
  })));
  if (!flat) return <><input type="hidden" name={name} value={initial} /><p className="help">This setting has a detailed structure and is managed by your administrator. It will be kept as it is.</p></>;
  return <fieldset className={repeater}><legend>Setting values</legend>
    <input type="hidden" name={name} value={serialise()} />
    <ol>{pairs.map((pair, index) => <li className={repeaterRow} key={index}><div className={repeaterFields}>
      <label htmlFor={`${id}-${index}-key`}>Name</label>
      <input id={`${id}-${index}-key`} value={pair.key} maxLength={100} onChange={(event) => setPairs(pairs.map((item, i) => (i === index ? { ...item, key: event.target.value } : item)))} />
      <label htmlFor={`${id}-${index}-value`}>Value</label>
      <input id={`${id}-${index}-value`} value={pair.value} maxLength={2000} onChange={(event) => setPairs(pairs.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)))} />
    </div><div className={repeaterActions}><button type="button" className={buttonClass("outline", { small: true })} onClick={() => setPairs(pairs.filter((_, i) => i !== index))}>Remove</button></div></li>)}</ol>
    <button type="button" className={buttonClass("outline", { small: true })} onClick={() => setPairs([...pairs, { key: "", value: "" }])}>+ Add setting</button>
  </fieldset>;
}
