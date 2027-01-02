import type { SectionContent, SectionType } from "./cms-sections";

// Public routes omit sections with nothing to show; admin previews render them regardless.
export function hasPublicContent(type: SectionType, content: SectionContent, media: Record<string, unknown> = {}): boolean {
  if (type === "faq") return (content as SectionContent<"faq">).items.length > 0;
  if (type === "content_block") return Boolean((content as SectionContent<"content_block">).body.trim());
  if (type === "media_gallery") return (content as SectionContent<"media_gallery">).items.some((item) => media[item.mediaAssetId]);
  if (type === "cta") {
    const cta = content as SectionContent<"cta">;
    return Boolean(cta.body.trim() || (cta.buttonLabel && cta.buttonHref));
  }
  return true;
}
