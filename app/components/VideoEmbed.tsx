"use client";

import Image from "next/image";
import { ResponsiveMediaImage } from "./ResponsiveMediaImage";
import { useState } from "react";
import type { SectionMedia } from "./SectionView";
import { videoFrame } from "@/lib/page-classes";

// Cross-origin iframes cannot report load failures, so reachability is checked on the server; the fallback also covers iframe errors and offline browsers.
export function VideoEmbed({ videoId, watchId, title, fallback }: { videoId: string | null; watchId?: string | null; title: string; fallback?: SectionMedia }) {
  const [failed, setFailed] = useState(false);
  if (videoId && !failed) {
    return <div className="w-[min(100%,760px)]">
      <div className={videoFrame}><iframe src={`https://www.youtube-nocookie.com/embed/${videoId}`} title={title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onError={() => setFailed(true)} /></div>
      <a className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
    </div>;
  }
  const watch = watchId ?? videoId;
  if (!fallback) return <div>
    <p className="empty-state">This video is currently unavailable.</p>
    {watch && <a className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href={`https://www.youtube.com/watch?v=${watch}`} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
  </div>;
  return <div className="w-[min(100%,760px)]">
    <figure className={`${videoFrame} video-fallback`}>
      {fallback.responsive
        ? <ResponsiveMediaImage media={fallback.responsive} alt={fallback.decorative ? "" : fallback.alt} fill sizes="(max-width: 768px) 100vw, 760px" style={{ objectFit: "cover" }} />
        : <Image src={fallback.url} alt={fallback.decorative ? "" : fallback.alt} fill sizes="(max-width: 768px) 100vw, 760px" style={{ objectFit: "cover" }} unoptimized={fallback.url.startsWith("/api/media/")} />}
      <figcaption className="visually-hidden">The video is currently unavailable.</figcaption>
    </figure>
    {watch && <a className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href={`https://www.youtube.com/watch?v=${watch}`} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
  </div>;
}
