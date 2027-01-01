import Image from "next/image";
import { ResponsiveMediaImage, type ResponsiveMedia } from "./ResponsiveMediaImage";
import Link from "next/link";
import { VideoEmbed } from "./VideoEmbed";
import { parseYouTubeId } from "@/lib/youtube";
import type { SectionContent, SectionType } from "@/lib/cms-sections";
import { buttonClass, buttonRowClass } from "@/lib/button-classes";
import { cms } from "@/lib/layout-classes";
import { eyebrow, lead } from "@/lib/ui-classes";
import { donateBanner, faqList, videoCaption } from "@/lib/page-classes";

export type SectionMedia = { url: string; alt: string; decorative: boolean; caption: string; responsive?: ResponsiveMedia };

const gallerySizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
const heroSizes = "(max-width: 768px) 100vw, 560px";

function Cta({ label, href, variant = "primary" }: { label: string; href: string; variant?: "primary" | "outline" | "gold" }) {
  if (!label || !href) return null;
  const className = buttonClass(variant);
  return href.startsWith("/") ? <Link className={className} href={href}>{label}</Link> : <a className={className} href={href} rel="noopener noreferrer">{label}</a>;
}

function Figure({ media, sizes, ratio }: { media: SectionMedia | undefined; sizes: string; ratio: string }) {
  if (!media) return null;
  return <figure className={cms.figure} style={{ aspectRatio: ratio }}>
    {media.responsive
      ? <ResponsiveMediaImage media={media.responsive} alt={media.decorative ? "" : media.alt} fill sizes={sizes} style={{ objectFit: "cover" }} />
      : <Image src={media.url} alt={media.decorative ? "" : media.alt} fill sizes={sizes} style={{ objectFit: "cover" }} unoptimized={media.url.startsWith("/api/media/")} />}
    {media.caption && <figcaption className={cms.figcaption}>{media.caption}</figcaption>}
  </figure>;
}

// Presentational and side-effect free so the admin live preview and the public site share one renderer.
export function SectionView({ type, content, media = {}, videoReachable = true }: { type: SectionType; content: SectionContent; media?: Record<string, SectionMedia>; videoReachable?: boolean }) {
  if (type === "video") {
    const video = content as SectionContent<"video">;
    const fallback = video.mediaAssetId ? media[video.mediaAssetId] : undefined;
    const videoId = parseYouTubeId(video.youtubeUrl);
    if (!videoId && !fallback) return null;
    return <section className={cms.section}>{video.heading && <h2>{video.heading}</h2>}<VideoEmbed videoId={videoReachable ? videoId : null} watchId={videoId} title={video.heading || "Video"} fallback={fallback} />{video.caption && <p className={videoCaption}>{video.caption}</p>}</section>;
  }
  if (type === "hero") {
    const hero = content as SectionContent<"hero">;
    return <section className={cms.hero}>
      <div>{hero.eyebrow && <p className={eyebrow}>{hero.eyebrow}</p>}<h2>{hero.title}</h2><p className={lead}>{hero.description}</p>
        <div className={buttonRowClass}><Cta {...hero.primaryCta} /><Cta {...hero.secondaryCta} variant="outline" /></div></div>
      <Figure media={hero.mediaAssetId ? media[hero.mediaAssetId] : undefined} sizes={heroSizes} ratio="16 / 9" />
    </section>;
  }
  if (type === "content_block") {
    const block = content as SectionContent<"content_block">;
    return <section className={cms.section}>{block.heading && <h2>{block.heading}</h2>}{block.body.split(/\n{2,}/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</section>;
  }
  if (type === "media_gallery") {
    const gallery = content as SectionContent<"media_gallery">;
    const items = gallery.items.filter((item) => media[item.mediaAssetId]);
    return <section className={cms.section}>{gallery.heading && <h2>{gallery.heading}</h2>}<div className={cms.galleryGrid}>{items.map((item) => <div key={item.mediaAssetId}><Figure media={{ ...media[item.mediaAssetId], caption: item.caption || media[item.mediaAssetId].caption }} sizes={gallerySizes} ratio="4 / 3" /></div>)}</div></section>;
  }
  if (type === "cta") {
    const cta = content as SectionContent<"cta">;
    return <section className={donateBanner}><div>{cta.heading && <h2>{cta.heading}</h2>}{cta.body && <p>{cta.body}</p>}</div><Cta label={cta.buttonLabel} href={cta.buttonHref} variant="gold" /></section>;
  }
  if (type === "faq") {
    const faq = content as SectionContent<"faq">;
    return <section className={cms.section}>{faq.heading && <h2>{faq.heading}</h2>}<div className={faqList}>{faq.items.map((item, index) => <details key={index}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></section>;
  }
  if (type === "header_nav") {
    const nav = content as SectionContent<"header_nav">;
    return <nav className={cms.navPreview} aria-label="Header preview">{nav.links.map((link, index) => <span className={cms.navLink} key={index}>{link.label}</span>)}{nav.ctaLabel && <strong className={cms.navCta}>{nav.ctaLabel}</strong>}</nav>;
  }
  const footer = content as SectionContent<"footer">;
  return <footer className={cms.footerPreview}><p>{footer.tagline}</p><div className={cms.footerColumns}>{footer.columns.map((column, index) => <div className={cms.footerColumn} key={index}><h3 className={cms.footerHeading}>{column.heading}</h3>{column.links.map((link, linkIndex) => <span key={linkIndex}>{link.label}</span>)}</div>)}</div></footer>;
}
