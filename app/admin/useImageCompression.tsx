"use client";

import { useCallback, useState } from "react";
import { compressForUpload, formatCompressionSummary, ImageCompressionError, type CompressionKind } from "../lib/image-compression";

export type CompressionStatus = { text: string; error?: boolean; done?: boolean } | null;

// Compresses the image in `file` before it is sent to the upload server action, which still validates it and keeps media unpublished.
export function useImageCompression(kind: CompressionKind = "editorial") {
  const [status, setStatus] = useState<CompressionStatus>(null);
  const prepare = useCallback(async (file: File): Promise<File | null> => {
    try {
      setStatus({ text: "Preparing image…" });
      const result = await compressForUpload(file, { kind, onProgress: (p) => setStatus({ text: p.message }) });
      setStatus({ text: formatCompressionSummary(result), done: true });
      return result.file;
    } catch (error) {
      setStatus({ text: error instanceof ImageCompressionError ? error.message : "We couldn’t prepare this image. Please try another.", error: true });
      return null;
    }
  }, [kind]);
  return { status, prepare };
}

export function CompressionPill({ status }: { status: CompressionStatus }) {
  if (!status) return null;
  return <p role={status.error ? "alert" : "status"} className={status.done ? "form-status compression-pill" : "form-status"}>{status.text}</p>;
}
