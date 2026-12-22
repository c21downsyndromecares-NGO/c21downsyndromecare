# Media audit and slot manifest

Generated from the repository scan on baseCommit `f0c9549`. The typed source of truth is [`app/lib/media-manifest.ts`](../app/lib/media-manifest.ts); `npm run images:audit` re-hashes every image under `public/` and `src/` and fails on drift.

## Findings

- 52 image files, **44 unique assets** (SHA-256 de-duplication). Duplicate groups:
  - `public/favicon.ico` = `public/logo192.png` = `public/logo512.png` = `src/assets/logo.PNG`
  - `public/c21-logo.png` = `src/assets/logo/logo.PNG`
  - `src/assets/logo-light-all.PNG` = `src/assets/logo/logo-light-all.PNG`
  - `src/assets/logo-light-text.PNG` = `src/assets/logo/logo-light-text.PNG`
  - `src/assets/describe2.jpg` = `src/assets/describe2 - Copy.jpg`
  - `src/assets/successImg.png` = `src/assets/successImg - Copy.png`
- The deployed Next.js app uses **one** image: `public/c21-logo.png` (header and footer, via `Brand.tsx` and `next/image` with `sizes`). Everything under `src/assets/` is legacy CRA reference material and is not served.
- Largest sources (convert before any use): `describe2.jpg` 3.4 MB, `contact-hero - Copy.png` 4.2 MB, `hero-bg.png` 2.2 MB, `project-bg.jpg` 1.9 MB, `hero-bg-home.jpg` 1.5 MB.
- `src/logo.svg` is the Create React App logo, not a C21 asset; it is excluded from any slot. `src/assets/map.svg` is a third-party illustration and must pass the SVG sanitiser before use.

## Slot map

| Slot | Route | Section | Aspect | Source | State |
|---|---|---|---|---|---|
| header-logo / footer-logo | `*` | site-header / site-footer | 4893 / 1824 | `public/c21-logo.png` | deployed, public (brand) |
| home-hero | `/` | hero | 16 / 9 | `src/assets/home/hero-bg-home.jpg` | candidate, private |
| about-hero | `/about` | hero | 16 / 9 | `src/assets/hero-bg-about.jpg` | candidate, private |
| about-story | `/about` | story | 4 / 3 | `src/assets/describe1.jpg` | candidate, private |
| about-gallery-1 | `/about` | gallery | 4 / 3 | `src/assets/describe2.jpg` | candidate, private |
| programs-hero | `/programs` | hero | 16 / 9 | `src/assets/project-bg.jpg` | candidate, private |
| programs-intro-1..3 | `/programs` | intro | 4 / 3 | `pro-a/b/c.png` | candidate, private |
| stories-hero | `/stories` | hero | 16 / 9 | `blog.png` | candidate, private |
| events-hero | `/events` | hero | 16 / 9 | `blog2.png` | candidate, private |
| contact-hero | `/contact` | hero | 16 / 9 | `contact-hero - Copy.png` | candidate, private |
| volunteer-hero | `/volunteer` | hero | 16 / 9 | `volunteer-landing.png` | candidate, private |
| get-involved-cta | `/get-involved` | cta | 16 / 9 | `objective-bg.png` | candidate, private |
| donate-hero | `/donate` | hero | 16 / 9 | `hero-bg.png` | candidate, private |
| partner-hero | `/partner` | hero | 16 / 9 | `hero-bg - Copy.png` | candidate, private |
| accessibility-hero | `/accessibility` | hero | 16 / 9 | `contact-bg.JPG` | candidate, private |
| faq-hero | `/faq` | hero | 4 / 3 | `faq-logo.png` | candidate, private |

Candidates are **proposals only**. Nobody has reviewed who is depicted in these legacy photographs, so every photograph is marked `consent: "required"` and `visibility: "private"`. They cannot become public until the file is uploaded to the media library, linked to an active publication consent record (guardian-confirmed for children) and published through `evaluateMediaPublication` / the database trigger. Remaining legacy files (icons, logo variants, `mailss.png`, `testimonial.png`, `achievement.png`, `successImg.png`, `volunteer.png`, `volunteer-landings.PNG`) have no slot and stay reference-only.

## Conversion pipeline

```bash
npm run images:audit    # verify the manifest matches disk (hash + duplicates)
npm run images:convert  # writes AVIF + WebP (max 2560 px wide) and sanitised SVGs to .generated/media (gitignored)
```

SVGs are passed through `app/lib/svg-sanitize.ts` (removes scripts, `foreignObject`, event handlers, external/`javascript:`/`data:` references) and skipped if still unsafe. Converted files are an offline build artefact: runtime delivery uses `next/image` (`images.formats` is `avif`, `webp`) with the `sizes` value recorded per slot. The media library accepts JPEG, PNG and WebP uploads only.

## Not verified

No converted asset has been visually reviewed, and no candidate image has been approved for publication.
