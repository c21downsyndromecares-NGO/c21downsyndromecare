import Link from "next/link";
import { z } from "zod";
import { SiteFrame } from "@/components/SiteFrame";
import { HeroSublines } from "@/components/HeroSublines";
import { VolunteersSection } from "@/components/VolunteersSection";
import { heroSublines, homePillars } from "@/lib/contact-info";
import { PublishedSections } from "@/components/PublishedSections";
import { getPublishedSections, getPublishedSetting, listFeaturedEvents, listFeaturedStories } from "@/lib/public-content";
import { buttonClass, buttonRowClass } from "@/lib/button-classes";
import { hero, section, sectionEvents, sectionFaq, sectionHeading, sectionHeadingRow } from "@/lib/layout-classes";
import { eyebrow, lead } from "@/lib/ui-classes";
import { badge, cardGrid, cardIcon, contentCard, donateBanner, eventCard, eventDate, familyBand, faqList, focusCard, focusNumber, textLink } from "@/lib/page-classes";

const homepageSettingsSchema = z.object({
  heroTitle: z.string().max(160).optional(),
  heroDescription: z.string().max(1000).optional(),
  missionTitle: z.string().max(160).optional(),
  missionDescription: z.string().max(1000).optional(),
  focusAreas: z.array(z.object({ title: z.string().min(1).max(100), description: z.string().min(1).max(500) })).max(6).optional(),
  familyTitle: z.string().max(160).optional(),
  familyDescription: z.string().max(1000).optional(),
  storiesTitle: z.string().max(160).optional(),
  eventsTitle: z.string().max(160).optional(),
  faqItems: z.array(z.object({ question: z.string().min(1).max(250), answer: z.string().min(1).max(1000) })).max(12).optional(),
}).passthrough();

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [stories, events, rawSettings, sections] = await Promise.all([listFeaturedStories(), listFeaturedEvents(), getPublishedSetting("homepage"), getPublishedSections("/")]);
  const heroSection = sections.find((section) => section.key === "hero" && section.type === "hero")?.content as { title: string; description: string } | undefined;
  const parsedSettings = rawSettings == null ? null : homepageSettingsSchema.safeParse(rawSettings);
  if (parsedSettings && !parsedSettings.success) throw new Error("The published homepage setting has invalid content; an administrator must review it.");
  const settings = parsedSettings?.success ? parsedSettings.data : {};
  const focusAreas = settings.focusAreas?.length ? settings.focusAreas : homePillars.map((title) => ({ title, description: "" }));
  return <SiteFrame>
    <main id="main">
      <section className={hero.section}>
        <div className={hero.copy}><p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation</p><h1 className={hero.title}>{heroSection?.title || settings.heroTitle || "Every Ability Deserves Opportunity"}</h1>{heroSection?.description || settings.heroDescription ? <p className={lead}>{heroSection?.description || settings.heroDescription}</p> : <HeroSublines lines={heroSublines} />}<div className={buttonRowClass}><Link className={buttonClass("primary")} href="/programs">Explore our programs <span aria-hidden="true">→</span></Link><Link className={buttonClass("outline")} href="/about">About Chromosome 21 Down Syndrome Care Foundation</Link></div><p className={hero.note}>Information is managed and published by Chromosome 21 Down Syndrome Care Foundation.</p></div>
        <div className={hero.art} aria-label="Illustrated blue and gold shapes representing connection and inclusion">        <div className={hero.circle}><span className={hero.circleTitle}>Together</span><span className={hero.circleText}>Every ability.<br />Every opportunity.</span></div><div className={hero.caption}>A community where everyone belongs</div></div>
      </section>
      <section className={section}><div className={sectionHeading}><p className={eyebrow}>Our mission</p><h2>{settings.missionTitle ?? "Change the world"}</h2><p>{settings.missionDescription ?? "Join us in our mission to empower individuals with Down syndrome and promote acceptance, understanding, and love."}</p></div><div className={cardGrid}>
        {focusAreas.map((area, index) => <article data-testid="pillar-card" className={focusCard} key={`${area.title}-${index}`}><span className={focusNumber}>{String(index + 1).padStart(2, "0")}</span><h3>{area.title}</h3>{area.description && <p>{area.description}</p>}<Link className={textLink} href="/programs">Explore programmes <span aria-hidden="true">→</span></Link></article>)}
      </div></section>
      <VolunteersSection />
      <section className={familyBand}><div><p className={eyebrow}>For families</p><h2>{settings.familyTitle ?? "Family information"}</h2><p>{settings.familyDescription ?? "Chromosome 21 Down Syndrome Care Foundation will publish confirmed family resources here."}</p></div><Link className={buttonClass("gold")} href="/resources">Explore resources</Link></section>
      <section className={section}><div className={sectionHeadingRow}><div><p className={eyebrow}>Community voices</p><h2>{settings.storiesTitle ?? "Stories shared with care"}</h2><p>Only featured stories that meet publication-consent requirements are shown.</p></div><Link className={textLink} href="/stories">All stories <span aria-hidden="true">→</span></Link></div>{stories.length ? <div className={cardGrid}>{stories.map((story) => <article className={contentCard} key={story.slug}><span className={cardIcon} aria-hidden="true">♡</span><span className={badge}>{story.category}</span><h3>{story.title}</h3><p>{story.summary}</p><Link className={textLink} href={`/stories/${story.slug}`}>Read story <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">No featured stories are currently published with consent.</p>}</section>
      <section className={sectionEvents}><div className={sectionHeadingRow}><div><p className={eyebrow}>Come together</p><h2>{settings.eventsTitle ?? "Upcoming events"}</h2><p>Events are shown in Africa/Lagos time.</p></div><Link className={textLink} href="/events">View events <span aria-hidden="true">→</span></Link></div>{events.length ? <div className={cardGrid}>{events.map((item) => <article className={`${contentCard} ${eventCard}`} key={item.slug}><span className={eventDate}>Chromosome 21<br />EVENT</span><div><span className={badge}>{item.category}</span><h3>{item.title}</h3><p>{item.description}</p>{item.starts_at && <p>{new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(item.starts_at))} WAT</p>}<Link className={textLink} href={`/events/${item.slug}`}>Event details <span aria-hidden="true">→</span></Link></div></article>)}</div> : <p className="empty-state">No featured upcoming events are currently published.</p>}</section>
      <section className={`${section} ${sectionFaq}`}><div><p className={eyebrow}>Questions</p><h2>How can we help?</h2><p className="text-(--muted)">Find answers or contact our team if you need more information.</p><Link className={buttonClass("primary", { extra: "mt-2" })} href="/faq">Visit the FAQ</Link></div>{settings.faqItems?.length ? <div className={faqList}>{settings.faqItems.map((item, index) => <details key={`${item.question}-${index}`}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div> : <p className="empty-state">Frequently asked questions will appear when published by Chromosome 21 Down Syndrome Care Foundation.</p>}</section>
      <section className={donateBanner}><div><p className={eyebrow}>Make a difference</p><h2>Support our mission</h2><p>Your contribution helps Chromosome 21 Down Syndrome Care Foundation continue its inclusion and family-support work.</p></div><Link className={buttonClass("gold")} href="/donate">Support Chromosome 21 Down Syndrome Care Foundation</Link></section>
      <PublishedSections route="/" />
    </main>
  </SiteFrame>;
}
