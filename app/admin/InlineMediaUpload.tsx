"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CompressionKind } from "../lib/image-compression";
import { FormErrorBanner } from "../components/FormErrorBanner";
import { networkMessage } from "../lib/action-result";
import { uploadMedia } from "./media-actions";
import { CompressionPill, useImageCompression } from "./useImageCompression";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formStatus } from "@/lib/ui-classes";
import { inlineUpload } from "@/lib/admin-classes";

// Not a <form>: it is embedded inside other admin forms. accept + capture-free input lets phones choose camera or gallery.
export type UploadHandle = { hasFile: () => boolean; upload: () => Promise<string | null> };

// Not a <form>: it is embedded inside other admin forms. accept + capture-free input lets phones choose camera or gallery.
// `handle` lets the parent form upload a chosen file automatically on Save, so "Upload and select" is optional.
export function InlineMediaUpload({ onUploaded, idPrefix, kind = "editorial", onHandle, altFallback }: { onUploaded: (id: string, label: string) => void; idPrefix: string; kind?: CompressionKind; onHandle?: (handle: UploadHandle) => void; altFallback?: () => string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ error?: boolean; text: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const { status, prepare } = useImageCompression(kind);
  const [decorative, setDecorative] = useState(false);
  const fileRef = useRef<File | null>(null);
  const altRef = useRef({ alt: "", decorative: false });
  useEffect(() => { fileRef.current = file; altRef.current = { alt, decorative }; }, [file, alt, decorative]);

  const doUpload = async (): Promise<string | null> => {
    const chosen = fileRef.current;
    if (!chosen) { setMessage({ error: true, text: "Choose an image first." }); return null; }
    const { alt: typed, decorative: isDecorative } = altRef.current;
    const altText = typed.trim() || (isDecorative ? "" : altFallback?.() ?? "");
    const data = new FormData(); data.set("alt_text", altText); data.set("caption", "");
    if (isDecorative) data.set("decorative", "on");
    setPending(true);
    try {
      const ready = await prepare(chosen);
      if (!ready) return null;
      data.set("file", ready);
      let result: Awaited<ReturnType<typeof uploadMedia>>;
      try { result = await uploadMedia({}, data); }
      catch { setMessage({ error: true, text: `${networkMessage} If the photo is very large, try a smaller one.` }); return null; }
      if (result.error || !result.id) { setMessage({ error: true, text: result.error ?? "The upload didn’t finish. Please try again." }); return null; }
      onUploaded(result.id, result.label ?? chosen.name);
      setMessage({ text: `${result.success} Selected.` });
      setFile(null); setAlt("");
      router.refresh();
      return result.id;
    } finally { setPending(false); }
  };
  const doUploadRef = useRef(doUpload);
  useEffect(() => { doUploadRef.current = doUpload; });
  useEffect(() => { onHandle?.({ hasFile: () => fileRef.current !== null, upload: () => doUploadRef.current() }); }, [onHandle]);
  const upload = () => { void doUpload(); };

  return <fieldset className={inlineUpload} data-pending={file ? "true" : "false"}><legend>Upload a new photo from this device</legend>
    <label htmlFor={`${idPrefix}-file`}>Choose a photo (JPEG, PNG or WebP). Large photos are made smaller automatically.</label>
    <input id={`${idPrefix}-file`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const chosen = event.target.files?.[0] ?? null; setFile(chosen); setMessage(null); }} />
    <label htmlFor={`${idPrefix}-alt`}>Describe this photo for visitors who use screen readers</label>
    <input id={`${idPrefix}-alt`} value={alt} maxLength={300} aria-describedby={`${idPrefix}-alt-help`} onChange={(event) => setAlt(event.target.value)} />
    <small id={`${idPrefix}-alt-help`} className="block text-(--muted)">For example: “Children laughing at our summer art class”.</small>
    <label className={checkboxRow}><input type="checkbox" checked={decorative} onChange={(event) => setDecorative(event.target.checked)} /> This photo is only decoration (no description needed)</label>
    <button type="button" className={buttonClass("plain")} disabled={pending} onClick={upload}>{pending ? "Uploading your photo…" : "Upload and use this photo"}</button>
    {status?.error ? <FormErrorBanner error={status.text} /> : <CompressionPill status={status} />}
    <FormErrorBanner error={message?.error ? message.text : null} />
    {message && !message.error && <p role="status" className={formStatus}>{message.text}</p>}
  </fieldset>;
}
