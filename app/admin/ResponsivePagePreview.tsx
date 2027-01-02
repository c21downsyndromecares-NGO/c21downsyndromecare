"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Brand } from "@/components/Brand";
import { SectionView } from "@/components/SectionView";
import type { SectionMedia } from "@/components/SectionView";
import { parseSectionContent, type SectionContent, type SectionSlot } from "@/lib/cms-sections";
import { fixedHeroCopy, pageCopy } from "@/lib/content";
import { parseYouTubeId } from "@/lib/youtube";

export type PreviewSectionState = { slot: SectionSlot; content: SectionContent | null };
type Viewport = "desktop" | "mobile";
const viewportSizes: Record<Viewport, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

export function calculatePreviewScale(width: number, height: number, frameWidth: number, frameHeight: number) {
  return Math.min(1, Math.max(0, width - 4) / frameWidth, Math.max(0, height - 4) / frameHeight);
}

function PreviewFrame({ viewport, active, availableWidth, availableHeight, children }: {
  viewport: Viewport;
  active: boolean;
  availableWidth: number;
  availableHeight: number;
  children: ReactNode;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const dimensions = viewportSizes[viewport];
  const scale = calculatePreviewScale(availableWidth, availableHeight, dimensions.width, dimensions.height);

  useLayoutEffect(() => {
    const frameDocument = iframeRef.current?.contentDocument;
    if (!frameDocument) return;
    const stylesheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
      .map((link) => `<link rel="stylesheet" href="${link.href}">`).join("");
    frameDocument.open();
    frameDocument.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${stylesheets}<style>html,body{margin:0;min-height:100%;}body{overflow-x:hidden}*{box-sizing:border-box}</style></head><body><div id="preview-root"></div></body></html>`);
    frameDocument.close();
    setPortalTarget(frameDocument.getElementById("preview-root"));
  }, []);

  return <div className={active ? "overflow-hidden overscroll-contain rounded-lg border-2 border-slate-500 bg-white shadow-xl" : "hidden"}
    style={{ width: dimensions.width * scale + 4, height: dimensions.height * scale + 4 }}>
    <iframe ref={iframeRef} title={`${viewport} draft page preview`} sandbox="allow-same-origin" className="origin-top-left border-0"
      style={{ width: dimensions.width, height: dimensions.height, transform: `scale(${scale})`, transformOrigin: "top left" }} />
    {portalTarget && createPortal(<div onClickCapture={(event) => {
      if ((event.target as Element).closest("a")) event.preventDefault();
    }} onSubmitCapture={(event) => event.preventDefault()}>{children}</div>, portalTarget)}
  </div>;
}

function hasContent(slot: SectionSlot, content: SectionContent, media: Record<string, SectionMedia>) {
  if (slot.type === "faq") return (content as SectionContent<"faq">).items.length > 0;
  if (slot.type === "media_gallery") return (content as SectionContent<"media_gallery">).items.some((item) => media[item.mediaAssetId]);
  if (slot.type === "content_block") return Boolean((content as SectionContent<"content_block">).body.trim());
  if (slot.type === "cta") {
    const cta = content as SectionContent<"cta">;
    return Boolean(cta.body.trim() || (cta.buttonLabel && cta.buttonHref));
  }
  if (slot.type === "video") {
    const video = content as SectionContent<"video">;
    return Boolean(parseYouTubeId(video.youtubeUrl) || (video.mediaAssetId && media[video.mediaAssetId]));
  }
  if (slot.type === "hero") {
    const hero = content as SectionContent<"hero">;
    return Boolean(hero.title || hero.description || hero.primaryCta.label || hero.secondaryCta.label || (hero.mediaAssetId && media[hero.mediaAssetId]));
  }
  if (slot.type === "header_nav") {
    const nav = content as SectionContent<"header_nav">;
    return Boolean(nav.links.length || nav.ctaLabel);
  }
  if (slot.type === "footer") {
    const footer = content as SectionContent<"footer">;
    return Boolean(footer.tagline || footer.columns.some((column) => column.links.length));
  }
  return false;
}

export function ResponsivePagePreview({ route, pageTitle, activeSlot, sections, media, warning, onClose, onPublish, publishDisabled, publishReason }: {
  route: string;
  pageTitle: string;
  activeSlot: SectionSlot;
  sections: PreviewSectionState[];
  media: Record<string, SectionMedia>;
  warning: string | null;
  onClose: () => void;
  onPublish: () => void;
  publishDisabled: boolean;
  publishReason: string | null;
}) {
  const frameAreaRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [availableSpace, setAvailableSpace] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const area = frameAreaRef.current;
    if (!area) return;
    const update = () => setAvailableSpace({ width: area.clientWidth, height: Math.max(200, window.innerHeight - 280) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(area);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const visibleSections = sections.flatMap(({ slot, content }) => {
    if (!content) return [];
    const parsed = parseSectionContent(slot.type, content);
    return !parsed.usedFallback && hasContent(slot, parsed.content, media) ? [{ slot, content: parsed.content }] : [];
  });
  const pagePath = route === "*" ? "/" : route;
  const pageText = fixedHeroCopy[pagePath] ?? pageCopy[pagePath.slice(1)];
  const heading = pagePath === "/about" ? "About us" : pageText?.title ?? pageTitle;
  const description = pageText?.description ?? "";
  const heroSection = visibleSections.find(({ slot }) => slot.type === "hero");
  const headerNav = visibleSections.find(({ slot }) => slot.type === "header_nav");
  const footerSection = visibleSections.find(({ slot }) => slot.type === "footer");
  const activeSectionVisible = visibleSections.some(({ slot }) => slot.route === activeSlot.route && slot.key === activeSlot.key);
  const previewTree: ReactNode = <div className="min-h-screen bg-(--surface) text-(--ink)">
    <div className="px-4 pt-4"><div role="status" className="rounded-lg bg-amber-100 px-4 py-3 text-center font-bold text-amber-950">Draft Preview — Not Published</div></div>
    <header className="mx-auto flex min-h-[68px] max-w-[1280px] items-center justify-between gap-4 border-b border-(--line) px-6 py-3">
      <Brand />
      {headerNav
        ? <SectionView type={headerNav.slot.type} content={headerNav.content} media={media} />
        : <><nav aria-label="Preview navigation" className="hidden items-center gap-5 min-[769px]:flex"><span>Home</span><span>About</span><span>Programmes</span><span>Stories</span></nav><span className="font-bold min-[769px]:hidden">Menu</span></>}
    </header>
    <main className="mx-auto min-h-[55vh] max-w-[1160px] px-6 py-8">
      {!heroSection && <><p className="mb-2 text-sm font-bold uppercase tracking-wide text-(--c21-blue)">{pageTitle}</p><h1>{heading}</h1>{description && <p>{description}</p>}</>}
      {visibleSections.filter(({ slot }) => !["header_nav", "footer"].includes(slot.type)).map(({ slot, content }) => <SectionView key={`${slot.route}|${slot.key}`} type={slot.type} content={content} media={media} videoReachable={false} />)}
      {warning && <p role="alert" className="my-4 rounded-lg border border-amber-700 bg-amber-50 p-4 font-semibold text-amber-950">{warning}</p>}
    </main>
    {footerSection
      ? <SectionView type={footerSection.slot.type} content={footerSection.content} media={media} />
      : <footer className="bg-(--footer-surface) px-6 py-8 text-white"><div className="mx-auto max-w-[1160px]"><Brand footer /><p className="mt-4">Contact our team · Privacy · Accessibility</p></div></footer>}
  </div>;

  if (typeof document === "undefined") return null;
  return <div className="fixed inset-0 z-[100] overflow-x-hidden overflow-y-auto overscroll-contain bg-slate-950/70 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="page-preview-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="mx-auto flex min-h-[calc(100dvh-24px)] w-full min-w-0 max-w-[1500px] flex-col rounded-xl bg-(--surface) p-4 text-(--ink) shadow-2xl sm:min-h-[calc(100dvh-48px)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--line) pb-4">
        <div><h2 id="page-preview-title" className="m-0 text-xl">Preview — {pageTitle}</h2><p className="m-0 mt-1 text-sm text-(--muted)">Edits sync as you type. Links and forms are disabled in preview.</p><span className="mt-2 inline-flex min-h-7 items-center rounded-full bg-emerald-100 px-3 text-xs font-bold text-emerald-950" aria-live="polite">Live sync on</span></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Preview viewport">
          <button type="button" className="min-h-11 rounded-md border border-(--line) px-3" aria-pressed={viewport === "desktop"} onClick={() => setViewport("desktop")}>Desktop 1440 × 900</button>
          <button type="button" className="min-h-11 rounded-md border border-(--line) px-3" aria-pressed={viewport === "mobile"} onClick={() => setViewport("mobile")}>Mobile 390 × 844</button>
        </div>
      </div>
      {!activeSectionVisible && <p className="mt-4 rounded-lg bg-(--surface-soft) px-4 py-3 text-sm" role="status">{activeSlot.label} has no displayable content in this draft; it will not appear as a section in this preview.</p>}
      <div className="w-full min-w-0 flex-1 px-2 py-5 sm:px-6 sm:py-8">
        <div ref={frameAreaRef} className="flex w-full min-w-0 flex-col items-center justify-center overflow-x-hidden overscroll-contain">
          {(["desktop", "mobile"] as const).map((size) => <PreviewFrame key={size} viewport={size} active={viewport === size} availableWidth={availableSpace.width} availableHeight={availableSpace.height}>{previewTree}</PreviewFrame>)}
        </div>
      </div>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border-t border-(--line) bg-(--surface) pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {publishDisabled && publishReason && <p className="m-0 w-full text-sm text-(--muted)" role="status">{publishReason}</p>}
        <button type="button" className="min-h-11 rounded-md border border-(--line) px-4" onClick={onClose}>Back to Edit</button>
        <button type="button" className="min-h-11 rounded-md bg-(--c21-blue) px-4 font-bold text-white disabled:opacity-50" disabled={publishDisabled} onClick={onPublish}>Publish</button>
      </div>
    </section>
  </div>;
}
