import { evaluateMediaPublication, type ConsentSummary, type MediaAsset, type PublicationCheck } from "./media-service";

// Sitewide media-slot manifest. Produced from the repository image audit (see docs/media-audit.md); `npm run images:audit`
// re-hashes the files and fails when this manifest drifts from disk.

export type MediaKind = "brand" | "photo" | "illustration" | "ui-icon";
export type MediaConsent = "not_required" | "required";
export type MediaStatus = "deployed" | "candidate" | "legacy-reference";

export type ManifestAsset = {
  hash: string; // first 10 hex chars of the SHA-256 of the file contents
  kind: MediaKind;
  width: number;
  height: number;
  files: readonly string[]; // identical copies; the first entry is canonical
  consent: MediaConsent;
};

export type MediaSlot = {
  id: string;
  route: string; // "*" for sitewide
  section: string; // registry section key from app/lib/cms-sections.ts
  assetHash: string;
  aspectRatio: string; // CSS aspect-ratio of the rendered slot
  sizes: string; // responsive `sizes` attribute for next/image
  status: MediaStatus;
  visibility: "public" | "private";
  note?: string;
};

const a = (hash: string, kind: MediaKind, width: number, height: number, files: string[], consent: MediaConsent = kind === "photo" ? "required" : "not_required"): ManifestAsset =>
  ({ hash, kind, width, height, files, consent });

export const mediaAssets: readonly ManifestAsset[] = [
  a("143565e2a3", "brand", 4893, 1824, ["public/c21-logo.png"]),
  a("48f86505ce", "brand", 4893, 1824, ["public/c21-logo-dark.png"]),
  a("0cfad6b167", "brand", 4893, 1824, ["src/assets/logo/logo.PNG"]),
  a("78e7986cba", "brand", 1941, 1634, ["public/logo192.png", "public/logo512.png", "src/assets/logo.PNG"]),
  a("65b72dfaec", "brand", 4893, 1824, ["src/assets/logo-light-all.PNG", "src/assets/logo/logo-light-all.PNG"]),
  a("ea8c4fc63b", "brand", 4893, 1824, ["src/assets/logo-light-text.PNG", "src/assets/logo/logo-light-text.PNG"]),
  a("9c58f905f9", "brand", 1941, 1634, ["src/assets/logo/logos.png"]),
  a("786d000681", "brand", 1991, 1686, ["src/assets/logo/logos2.PNG"]),
  a("cce878f101", "photo", 2048, 1362, ["src/assets/home/hero-bg-home.jpg"]),
  a("f4a36e8bbb", "photo", 2910, 1500, ["src/assets/hero-bg-about.jpg"]),
  a("5370ef938b", "photo", 2910, 1500, ["src/assets/project-bg.jpg"]),
  a("f28d0a2485", "photo", 2910, 1500, ["src/assets/project-bg - Copy.jpg"]),
  a("b4ff3aa2f2", "photo", 2910, 1500, ["src/assets/contact-hero - Copy.png"]),
  a("636d0cb46f", "photo", 2910, 1500, ["src/assets/hero-bg.png"]),
  a("d743e85eb3", "photo", 1232, 644, ["src/assets/hero-bg - Copy.png"]),
  a("12702bdf20", "photo", 2023, 1229, ["src/assets/contact-bg.JPG"]),
  a("c6f44fe638", "photo", 1232, 535, ["src/assets/volunteer-landing.png"]),
  a("e387887043", "photo", 2805, 960, ["src/assets/volunteer-landings.PNG"]),
  a("7f8c6f9138", "photo", 616, 553, ["src/assets/volunteer.png"]),
  a("e2ffa724f2", "photo", 712, 505, ["src/assets/describe1.jpg"]),
  a("6a5aaa434e", "photo", 5001, 3145, ["src/assets/describe2.jpg", "src/assets/describe2 - Copy.jpg"]),
  a("106ba2eaee", "photo", 742, 417, ["src/assets/blog.png"]),
  a("9546cc375c", "photo", 742, 417, ["src/assets/blog2.png"]),
  a("3911c14df7", "photo", 296, 220, ["src/assets/pro-a.png"]),
  a("b3ee868ba1", "photo", 296, 220, ["src/assets/pro-b.png"]),
  a("2928bc9b95", "photo", 296, 220, ["src/assets/pro-c.png"]),
  a("8b3091fcaf", "photo", 1229, 754, ["src/assets/objective-bg.png"]),
  a("788101ad4d", "photo", 1232, 282, ["src/assets/achievement.png"]),
  a("8e577ce9b0", "photo", 553, 246, ["src/assets/successImg.png", "src/assets/successImg - Copy.png"]),
  a("f4ba31f50d", "photo", 50, 50, ["src/assets/testimonial.png"]),
  a("b44cbf7ca3", "illustration", 354, 267, ["src/assets/faq-logo.png"]),
  a("e567980f83", "illustration", 512, 512, ["src/assets/mailss.png"]),
  a("356233f220", "illustration", 687, 631, ["src/assets/map.svg"]),
  a("eb738c2ea6", "ui-icon", 40, 40, ["src/assets/icons/donation.png"]),
  a("28dc84fde5", "ui-icon", 21, 24, ["src/assets/icons/location.png"]),
  a("0f9e934dd7", "ui-icon", 25, 18, ["src/assets/icons/mail.png"]),
  a("2df2783aff", "ui-icon", 40, 37, ["src/assets/icons/missions.png"]),
  a("50d8220b3c", "ui-icon", 50, 29, ["src/assets/icons/projects.png"]),
  a("9d2219a8bf", "ui-icon", 24, 25, ["src/assets/icons/tel.png"]),
  a("f7b84d18af", "ui-icon", 28, 27, ["src/assets/icons/time.png"]),
  a("cb300a6bf0", "ui-icon", 50, 32, ["src/assets/icons/volunteers.png"]),
  a("29d306535b", "ui-icon", 62, 62, ["src/assets/location.png"]),
  a("45c9e30191", "ui-icon", 62, 62, ["src/assets/mail.png"]),
  a("dde648d282", "ui-icon", 62, 62, ["src/assets/phone.png"]),
  a("32e8a7d133", "ui-icon", 62, 62, ["src/assets/time.png"]),
  a("ecc203fbd1", "illustration", 842, 595, ["src/logo.svg"]),
];

const heroSizes = "(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 640px";
const wideSizes = "100vw";
const cardSizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
const logoSizes = "(max-width: 760px) 142px, 190px";

const candidate = (id: string, route: string, section: string, assetHash: string, aspectRatio: string, sizes: string, note: string): MediaSlot =>
  ({ id, route, section, assetHash, aspectRatio, sizes, status: "candidate", visibility: "private", note });

export const mediaSlots: readonly MediaSlot[] = [
  { id: "header-logo", route: "*", section: "site-header", assetHash: "143565e2a3", aspectRatio: "4893 / 1824", sizes: logoSizes, status: "deployed", visibility: "public" },
  { id: "footer-logo", route: "*", section: "site-footer", assetHash: "143565e2a3", aspectRatio: "4893 / 1824", sizes: logoSizes, status: "deployed", visibility: "public" },
  candidate("home-hero", "/", "hero", "cce878f101", "16 / 9", heroSizes, "Legacy homepage photograph; verify who is depicted before use."),
  candidate("about-hero", "/about", "hero", "f4a36e8bbb", "16 / 9", heroSizes, "Legacy about-page banner."),
  candidate("about-story", "/about", "story", "e2ffa724f2", "4 / 3", cardSizes, "Legacy 'describe' photograph."),
  candidate("about-gallery-1", "/about", "gallery", "6a5aaa434e", "4 / 3", cardSizes, "Large legacy photograph (3.5 MB source); convert before use."),
  candidate("programs-hero", "/programs", "hero", "5370ef938b", "16 / 9", heroSizes, "Legacy project banner (1.9 MB source)."),
  candidate("programs-intro-1", "/programs", "intro", "3911c14df7", "4 / 3", cardSizes, "Legacy programme card image; low resolution."),
  candidate("programs-intro-2", "/programs", "intro", "b3ee868ba1", "4 / 3", cardSizes, "Legacy programme card image; low resolution."),
  candidate("programs-intro-3", "/programs", "intro", "2928bc9b95", "4 / 3", cardSizes, "Legacy programme card image; low resolution."),
  candidate("stories-hero", "/stories", "hero", "106ba2eaee", "16 / 9", heroSizes, "Legacy blog image; stories require consent per image."),
  candidate("events-hero", "/events", "hero", "9546cc375c", "16 / 9", heroSizes, "Legacy blog image."),
  candidate("contact-hero", "/contact", "hero", "b4ff3aa2f2", "16 / 9", wideSizes, "Legacy contact banner (4.2 MB source)."),
  candidate("volunteer-hero", "/volunteer", "hero", "c6f44fe638", "16 / 9", heroSizes, "Legacy volunteer landing image."),
  candidate("get-involved-cta", "/get-involved", "cta", "8b3091fcaf", "16 / 9", heroSizes, "Legacy objective banner."),
  candidate("donate-hero", "/donate", "hero", "636d0cb46f", "16 / 9", wideSizes, "Legacy hero (2.2 MB source)."),
  candidate("partner-hero", "/partner", "hero", "d743e85eb3", "16 / 9", heroSizes, "Legacy hero variant."),
  candidate("accessibility-hero", "/accessibility", "hero", "12702bdf20", "16 / 9", heroSizes, "Legacy contact background; reassign if unsuitable."),
  candidate("faq-hero", "/faq", "hero", "b44cbf7ca3", "4 / 3", cardSizes, "Legacy FAQ illustration."),
];

export function findAsset(hash: string): ManifestAsset | undefined {
  return mediaAssets.find((asset) => asset.hash === hash);
}

export function duplicateGroups(): { hash: string; files: readonly string[] }[] {
  return mediaAssets.filter((asset) => asset.files.length > 1).map((asset) => ({ hash: asset.hash, files: asset.files }));
}

// Slots whose asset needs consent can only be public when a linked media record passes the same check as the database trigger.
export function canPublishSlot(
  slot: MediaSlot,
  media: Pick<MediaAsset, "alt_text" | "decorative" | "archived_at" | "consent_record_id"> | null,
  consent: ConsentSummary | null,
): PublicationCheck {
  const asset = findAsset(slot.assetHash);
  if (!asset) return { ok: false, reason: "The slot references an unknown asset." };
  if (asset.consent === "not_required") return { ok: true };
  if (!media) return { ok: false, reason: "Upload this image to the media library and record publication consent before publishing." };
  return evaluateMediaPublication(media, consent);
}

// Invariant: nothing needing consent may be marked public by the manifest itself.
export function manifestViolations(): string[] {
  const hashes = new Set(mediaAssets.map((asset) => asset.hash));
  return mediaSlots.flatMap((slot) => {
    const asset = findAsset(slot.assetHash);
    const problems: string[] = [];
    if (!asset || !hashes.has(slot.assetHash)) problems.push(`${slot.id}: unknown asset`);
    else if (asset.consent === "required" && slot.visibility === "public") problems.push(`${slot.id}: consent-required asset marked public`);
    return problems;
  });
}
