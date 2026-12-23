"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { CompressionKind } from "../lib/image-compression";
import { FormErrorBanner } from "../components/FormErrorBanner";
import { networkMessage } from "../lib/action-result";
import { uploadMedia } from "./media-actions";
import { CompressionPill, useImageCompression } from "./useImageCompression";
import { buttonClass } from "@/lib/button-classes";
import { checkboxRow, formStatus } from "@/lib/ui-classes";
import { inlineUpload } from "@/lib/admin-classes";

// Not a <form>: it is embedded inside other admin forms. accept + capture-free input lets phones choose camera or gallery.
export function InlineMediaUpload({ onUploaded, idPrefix, kind = "editorial" }: { onUploaded: (id: string, label: string) => void; idPrefix: string; kind?: CompressionKind }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error?: boolean; text: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const { status, prepare } = useImageCompression(kind);
  const [decorative, setDecorative] = useState(false);

  const upload = () => {
    if (!file) return setMessage({ error: true, text: "Choose an image first." });
    const data = new FormData(); data.set("alt_text", alt); data.set("caption", "");
    if (decorative) data.set("decorative", "on");
    startTransition(async () => {
      const ready = await prepare(file);
      if (!ready) return;
      data.set("file", ready);
      let result: Awaited<ReturnType<typeof uploadMedia>>;
      try { result = await uploadMedia({}, data); }
      catch { return setMessage({ error: true, text: `${networkMessage} If the photo is very large, try a smaller one.` }); }
      if (result.error || !result.id) return setMessage({ error: true, text: result.error ?? "The upload didn’t finish. Please try again." });
      onUploaded(result.id, result.label ?? file.name);
      setMessage({ text: `${result.success} Selected.` });
      setFile(null); setAlt("");
      router.refresh();
    });
  };

  return <fieldset className={inlineUpload} data-pending={file ? "true" : "false"}><legend>Upload from this device</legend>
    <label htmlFor={`${idPrefix}-file`}>Image file (JPEG, PNG or WebP — large photos are shrunk automatically)</label>
    <input id={`${idPrefix}-file`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const chosen = event.target.files?.[0] ?? null; setFile(chosen); setMessage(null); }} />
    <label htmlFor={`${idPrefix}-alt`}>Alternative text</label>
    <input id={`${idPrefix}-alt`} value={alt} maxLength={300} onChange={(event) => setAlt(event.target.value)} />
    <label className={checkboxRow}><input type="checkbox" checked={decorative} onChange={(event) => setDecorative(event.target.checked)} /> Decorative image</label>
    <button type="button" className={buttonClass("plain")} disabled={pending} onClick={upload}>{pending ? "Uploading…" : "Upload and select"}</button>
    {status?.error ? <FormErrorBanner error={status.text} /> : <CompressionPill status={status} />}
    <FormErrorBanner error={message?.error ? message.text : null} />
    {message && !message.error && <p role="status" className={formStatus}>{message.text}</p>}
  </fieldset>;
}
