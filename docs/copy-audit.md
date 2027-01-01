# C21 copy audit

Scope: approved C21 copy found in the repository (`app/`, `docs/`, `README.md`, legacy CRA `src/`) and on the live site.

## Source limits (read first)

- **Live site not fetched.** `https://c21downsyndromcares.org/` (and the variant `c21downsyndromecares.org`) did not resolve from this environment (DNS failure), so no live page was read directly.
- Live-site wording below comes only from **search-engine snippets of the homepage** and from the legacy CRA `src/` code that powered that site. Treat it as **unverified until the owner confirms** it against the live pages.
- Live CMS content (Contentful: FAQ entries, projects, articles, volunteers, testimonials, achievements, team, vision/mission/goal) is not in the repository, so it could not be audited.

## How copy is wired

`getSlotSeed()` in `app/lib/cms-sections.ts` provides **starting drafts** in the admin section editor (`/admin/sections`) for slots that have no saved draft. Seeds are:

- never published automatically and never used as public fallbacks (public pages keep their built-in copy until an editor saves and publishes);
- validated by the existing Zod schemas (every seed is covered by `tests/cms-sections.test.ts`);
- still subject to RBAC, escaped rendering and consent-gated publishing.

Status key: **approved** = wired as seed; **needs-cleanup** = wired only after the noted correction; **hold** = not wired, safeguarding/legal/owner review needed.

## Block mapping

| Block | Source | Route | Registry key | Field | Status |
|---|---|---|---|---|---|
| "We rise by lifting others" / "Join the movement for compassionate inclusion." | `src/chunks/Landing.jsx`, `Home.js` | `/` | `hero` | `title`, `description` | needs-cleanup (title case normalised; rotating taglines not used) |
| "Change the world" + mission sentence | `Home.js` (also live snippet) | `/` | `highlights` | `heading`, `body` | approved (live wording unverified) |
| About intro, dignity/opportunity paragraph, outreach paragraph, "parent, educator, ally" line | `src/routes/about/About.js` | `/about` | `story` | `heading`, `body` | needs-cleanup (double space, curly apostrophes and em-dashes normalised) |
| "About us" + one-line description | `AboutLanding.jsx`, `About.js` | `/about` | `hero` | `title`, `description` | approved |
| "Contact us today" | `ContactLanding.jsx` | `/contact` | `hero` | `title` | approved (exclamation dropped) |
| "Volunteer with us" + invitation | `Volunteer.jsx` | `/volunteer` | `hero` | `title`, `description` | approved |
| "Frequently asked questions" + "Get clarity on how to volunteer, donate, or partner with us." | `FaqLanding.jsx` | `/faq` | `hero` | `title`, `description` | needs-cleanup (legacy typo "Frequently Ask Question") |
| "Make a difference" + donation sentence | `Donation.js` | `/donate` | `support-cta` | `heading`, `body` | approved |
| "Join us in creating a more inclusive tomorrow" + Volunteer button | `About.js` | `/get-involved` | `cta` | `heading`, `buttonLabel`, `buttonHref` | approved |
| Footer "About Us" paragraph | `Footer.js`, live snippet | `*` | `site-footer` | no field (tagline only) | approved copy, no schema field; stays in built-in page copy |
| Header navigation labels | `Navbar.js` | `*` | `site-header` | `links` | approved; see parity note |
| FAQ questions/answers | Contentful only | `/faq` | `faq` | `items` | hold: not in repo; owner must supply |
| Projects list/descriptions | Contentful only | `/programs` | `intro` | n/a | hold: not in repo; do not invent programmes |
| Articles | Contentful only | `/stories` | n/a | n/a | hold: not in repo |
| Opening hours, phone numbers, emails | `Contact.js`, `Footer.js` | `/contact` | n/a | n/a | public contact email is `contact@c21downsyndromecare.org`; address is configurable through `CONTACT_TO_EMAIL` or the published `site_config.contactEmail` setting |
| "Conveniently located with full accessibility" | `Contact.js` | `/contact` | n/a | n/a | hold: unverified accessibility claim |
| "All donations are secure and tax-deductible" | `Donation.js` | `/donate` | n/a | n/a | hold: legal/tax claim needs approval |
| "Sponsor a child with Down syndrome" tagline | `Landing.jsx`, `Home.js` | `/` | `hero` | n/a | safeguarding-hold: implies child sponsorship; no programme documented |
| Achievement counters (projects done, volunteers, missions) | `Home.js` (Contentful) | `/` | n/a | n/a | hold: impact figures must not be invented or published without evidence |
| Privacy policy / Terms (legacy) | `PrivacyPolicy.jsx`, `TermsAndConditions.jsx` | `/privacy`, `/terms` | n/a | n/a | hold: remain "Draft, legal review required" |

## Safeguarding and consent flags (not published)

- **Testimonials** (`Home.js` "Testimonials", `src/assets/testimonial.png`): identifiable quotes and photo. Need documented consent (guardian where a child is involved) before any use. Not seeded.
- **Volunteer bios and photos** ("Our Volunteers" on `/`, `src/assets/*` volunteer images, team in About): need individual consent and verified media metadata. Not seeded.
- **Any media reference** (hero/about imagery, `describe*.jpg`): remains governed by `app/lib/media-manifest.ts`; unconsented assets cannot be published.
- Anything mentioning individual children, sponsorship or beneficiary stories requires safeguarding lead sign-off.

## Header navigation parity

- Single source: `app/lib/nav-links.ts` (`primaryNavLinks`, `navCta`). It drives the interactive `Navigation` (desktop bar and mobile drawer) **and** the `header_nav` default in `app/lib/cms-sections.ts`, so the built-in nav and CMS default cannot diverge (checked in `tests/cms-sections.test.ts`).
- Order, desktop and mobile: Home, About, Contact, Volunteer, Projects, Articles, FAQ, then the Donate button. Home is inline in the bar, not under the logo. Breadcrumbs only appear on sub-pages.
- Label to route mapping: Projects → `/programs`, Articles → `/stories`. `/projects` redirects to `/programs`; `/articles` redirects to `/stories` when no CMS page exists at `/articles`.
- **Parity gap:** the interactive nav still reads these built-in links; a *published* `site-header` section is stored and previewed in the CMS but is not yet consumed by `Navigation`. Events, Resources, Partner and policy pages remain reachable through the footer, the mobile policy links and page content.
- Removed from the header: the About and Get involved dropdowns, Events and Resources links (now footer/page links).

## Owner-directed parity update (2026-12-23)

The site owner supplied the following copy to match c21downsyndromecare.org, which supersedes the earlier holds: contact phones/emails/hours, the rotating home sublines (including "Sponsor a child with Down syndrome") and the six home pillar titles. Pillar descriptions, figures and completed-project results remain unpublished. The sponsorship subline still needs safeguarding lead sign-off because no sponsorship programme is documented. Volunteer photos are managed in Admin > Volunteer carousel and cannot be published without the documented-consent confirmation (enforced by validation and a database check).
