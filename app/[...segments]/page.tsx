import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ContactForm } from "@/components/ContactForm";
import { VolunteerForm } from "@/components/VolunteerForm";
import { VolunteersSection } from "@/components/VolunteersSection";
import { contactInfo } from "@/lib/contact-info";
import { getSiteConfig } from "@/lib/public-site-config.server";
import { SocialLinks } from "@/components/SocialLinks";
import { ProgramFilters } from "@/components/ProgramFilters";
import { PublishedSections } from "@/components/PublishedSections";
import { SiteFrame } from "@/components/SiteFrame";
import { fixedHeroCopy, pageCopy } from "@/lib/content";
import { getHeroOverride, getPublishedPage, getPublishedSetting, getResource, listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";
import { buttonClass, buttonRowClass } from "@/lib/button-classes";
import { cms, section, sectionHeading } from "@/lib/layout-classes";
import { eyebrow, formLayout, lead } from "@/lib/ui-classes";
import { articleMain, badge, cardGrid, cardIcon, contactDetails, contentCard, faqList, infoCard, infoGrid, pageHeading, pageMain, textLink } from "@/lib/page-classes";


type Props = { params: Promise<{ segments: string[] }> };
const labels: Record<string, string> = {
  "get-involved": "Get involved",
  partner: "Partner with us",
  contact: "Contact",
  volunteer: "Volunteer",
  programs: "Our programs",
  stories: "Stories",
  events: "Events",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { segments } = await params;
  const path = segments.join("/");
  if (segments[0] === "resources" && segments.length === 2) {
    const resource = await getResource(segments[1]);
    return { title: resource?.title ?? "Resource" };
  }
  const cmsPage = await getPublishedPage(path);
  return {
    title: cmsPage?.title ?? pageCopy[path]?.title ?? labels[path] ?? path,
    ...(pageCopy[path]?.eyebrow.includes("Draft") ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ContentPage({ params }: Props) {
  const { segments } = await params;
  const path = segments.join("/");
  if (path === "admin") notFound();
  if (path === "projects") redirect("/programs");
  const hero = await getHeroOverride(`/${path}`);
  const contactEmail = path === "contact" ? (await getSiteConfig()).contactEmail : null;
  if (path === "programs") {
    const programs = await listPrograms();
    return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Programmes</p><h1>{hero.title || fixedHeroCopy["/programs"].title}</h1><p>{hero.description || fixedHeroCopy["/programs"].description}</p></div>{programs.length ? <ProgramFilters programs={programs} /> : <div className="empty-state"><p>Programme details will appear here once they are confirmed and published. Until then, please contact our team for verified information.</p><Link className={buttonClass("outline", { extra: "mt-2 min-h-11" })} href="/contact">Contact our team</Link></div>}<PublishedSections route="/programs" /></main></SiteFrame>;
  }
  if (path === "resources") {
    const resources = await listResources();
    return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Learn and share</p><h1>{hero.title || fixedHeroCopy["/resources"].title}</h1><p>{hero.description || fixedHeroCopy["/resources"].description}</p></div>{resources.length ? <div className={cardGrid}>{resources.map((resource) => <article className={contentCard} key={resource.slug}><h2>{resource.title}</h2><p>{resource.summary}</p><Link className={textLink} href={`/resources/${resource.slug}`}>Read resource <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">No resources are currently published. Please contact Chromosome 21 Down Syndrome Care Foundation if you need information.</p>}<PublishedSections route="/resources" /></main></SiteFrame>;
  }
  if (path === "faq") {
  const rawFaqs = await getPublishedSetting("faqs");
  const faqSchema = z.object({ items: z.array(z.object({ question: z.string().min(1).max(250), answer: z.string().min(1).max(1000) })).max(30) });
  const parsedFaqs = rawFaqs == null ? null : faqSchema.safeParse(rawFaqs);
  if (parsedFaqs && !parsedFaqs.success) throw new Error("Published FAQ content is invalid and requires administrator review.");
  const items = parsedFaqs?.success ? parsedFaqs.data.items : [];
  return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Helpful information</p><h1>{hero.title || fixedHeroCopy["/faq"].title}</h1><p>{hero.description || fixedHeroCopy["/faq"].description}</p></div>{items.length ? <div className={faqList}>{items.map((item, index) => <details key={`${item.question}-${index}`}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div> : <div className="empty-state"><p>No frequently asked questions are published yet. If you have a question, we are happy to help.</p><Link className={buttonClass("primary", { extra: "mt-2 min-h-11" })} href="/contact">Contact our team</Link></div>}<PublishedSections route="/faq" /></main></SiteFrame>;
}
  if (segments[0] === "resources" && segments.length === 2) {
    const resource = await getResource(segments[1]);
    if (!resource) notFound();
    return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${articleMain}`}><p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation resource</p><h1>{resource.title}</h1><p className={lead}>{resource.summary}</p><div className="story-body">{resource.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></main></SiteFrame>;
  }
  if (path === "stories" || path === "events") {
    const items = path === "stories" ? await listStories() : await listEvents();
    return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation community</p><h1>{hero.title || fixedHeroCopy[`/${path}`].title}</h1><p>{hero.description || fixedHeroCopy[`/${path}`].description}</p></div>{items.length ? <div className={cardGrid}>{items.map((item) => <article className={contentCard} key={item.slug}><span className={badge}>{item.category}</span><h2>{item.title}</h2><p>{"summary" in item ? item.summary : item.description}</p><Link className={textLink} href={`/${path}/${item.slug}`}>View details <span aria-hidden="true">→</span></Link></article>)}</div> : <div className="empty-state"><p>{path === "stories" ? "No stories are currently published. New stories will appear only after appropriate consent and editorial approval." : "No upcoming events are currently published. Please contact Chromosome 21 Down Syndrome Care Foundation for current information."}</p>{path === "stories" && <Link className={buttonClass("outline", { extra: "mt-2 min-h-11" })} href="/contact">Ask about sharing a story</Link>}</div>}<PublishedSections route={`/${path}`} /></main></SiteFrame>;
  }
  const page = pageCopy[path];
  const cmsPage = await getPublishedPage(path);
  if (cmsPage) return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Chromosome 21 Down Syndrome Care Foundation</p><h1>{cmsPage.title}</h1><p>{cmsPage.description}</p></div>{cmsPage.sections.map((section, index) => <section className={cms.section} key={`${section.section_type}-${index}`}>{section.heading && <h2>{section.heading}</h2>}{section.body.split(/\n{2,}/).map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}{section.media && <figure><Image src={section.media.url} alt={section.media.decorative ? "" : section.media.alt} width={1000} height={650} unoptimized /><figcaption>{section.media.caption}</figcaption></figure>}</section>)}</main></SiteFrame>;
  if (path === "articles") redirect("/stories");
  if (!page && !labels[path]) notFound();
  const title = hero.title || page?.title || labels[path];
  const copy = hero.description || page?.description || (path === "volunteer" ? fixedHeroCopy["/volunteer"].description : "Contact Chromosome 21 Down Syndrome Care Foundation to explore ways to work together.");
  const withForm = ["contact", "volunteer", "partner"].includes(path);
  const aboutPillarCopy: Record<string, string> = {
    "Our mission": "At Chromosome 21 Down Syndrome Care Foundation, we believe that every person deserves dignity, opportunity, and a voice that is heard. Our mission is to foster inclusion, celebrate abilities, and build a world where differences are embraced, not just accepted.",
    "Our story": "Through outreach programs, family support, and awareness campaigns, we stand beside individuals with Down syndrome and their families, amplifying their strengths and advocating for their rights. Whether you are a parent, educator, ally, or advocate, there is a place for you here.",
    "Governance and transparency": "We publish confirmed information, protect family and donor data, and use recorded consent before sharing identifiable stories or images. Governance, safeguarding and publication procedures are reviewed before material goes live.",
  };
  return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>{page?.eyebrow ?? "Get involved"}</p><h1>{path === "about" ? "About us" : title}</h1><p>{copy}</p></div>
    {page?.points && <div className={path === "about" ? cardGrid : infoGrid}>{page.points.map((point) => <article className={infoCard} id={point === "Our mission" ? "mission" : point === "Governance and transparency" ? "governance" : point === "Our story" ? "story" : undefined} key={point}><span className={cardIcon} aria-hidden="true">✳</span><h2>{point}</h2><p>{path === "about" ? aboutPillarCopy[point] : path === "faq" ? "For personal guidance, please contact the Chromosome 21 Down Syndrome Care Foundation team." : "Learn more by contacting the foundation."}</p></article>)}</div>}
    {path === "about" && <>
      <section className={section}><div className={sectionHeading}><p className={eyebrow}>Our vision</p><h2>A world where differences are embraced</h2></div></section>
      <PublishedSections route="/about" include={["video"]} />
      <section className={section}><div className={buttonRowClass}><Link className={buttonClass("primary")} href="/volunteer">Volunteer</Link><Link className={buttonClass("gold")} href="/donate">Donate</Link><Link className={buttonClass("outline")} href="/programs">Find out more</Link></div></section>
      <VolunteersSection />
    </>}
    {path === "contact" && <address className={contactDetails}><strong>{contactInfo.location}</strong>{contactInfo.hours.map((line) => <span key={line}>{line}</span>)}<a className="inline-flex min-h-11 w-fit items-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)" href={`mailto:${contactEmail ?? contactInfo.emails[0]}`}>{contactEmail ?? contactInfo.emails[0]}</a>{contactInfo.phones.map((phone) => <a className="inline-flex min-h-11 w-fit items-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)" key={phone.href} href={phone.href}>{phone.label}</a>)}<SocialLinks className="mt-3 [&_a]:border-slate-300 [&_a]:text-slate-700" /></address>}
    {withForm && <div className={formLayout}><div><h2>{path === "volunteer" ? "Volunteer With Us" : path === "partner" ? "Partnership enquiry" : "Your Feedback Is Much Appreciated!"}</h2><p>We will use your details only to respond to your request. Please avoid sharing sensitive personal or medical information.</p></div>{path === "volunteer" ? <VolunteerForm /> : <ContactForm kind="inquiry" />}</div>}
    {path !== "about" && <PublishedSections route={`/${path}`} />}
  </main></SiteFrame>;
}
