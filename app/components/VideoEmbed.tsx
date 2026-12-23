"use client";

import Image from "next/image";
import { useState } from "react";
import type { SectionMedia } from "./SectionView";
import { videoFrame } from "@/lib/page-classes";

// Cross-origin iframes cannot report load failures, so reachability is checked on the server; the fallback also covers iframe errors and offline browsers.
export function VideoEmbed({ videoId, title, fallback }: { videoId: string | null; title: string; fallback?: SectionMedia }) {
  const [failed, setFailed] = useState(false);
  if (videoId && !failed) {
    return <div className={videoFrame}><iframe src={`https://www.youtube-nocookie.com/embed/${videoId}`} title={title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onError={() => setFailed(true)} /></div>;
  }
  if (!fallback) return <p className="empty-state">This video is currently unavailable.</p>;
  return <figure className={`${videoFrame} video-fallback`}>
    <Image src={fallback.url} alt={fallback.decorative ? "" : fallback.alt} fill sizes="(max-width: 768px) 100vw, 760px" style={{ objectFit: "cover" }} />
    <figcaption className="visually-hidden">The video is currently unavailable.</figcaption>
  </figure>;
}
