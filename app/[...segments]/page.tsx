import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ContactForm } from "@/components/ContactForm";
import { ProgramFilters } from "@/components/ProgramFilters";
import { PublishedSections } from "@/components/PublishedSections";
import { SiteFrame } from "@/components/SiteFrame";
import { pageCopy } from "@/lib/content";
import { getPublishedPage, getPublishedSetting, getResource, listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";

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
  if (path === "programs") {
    const programs = await listPrograms();
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">Discover</p><h1>Our programs</h1><p>Explore C21’s published programme information.</p></div>{programs.length ? <ProgramFilters programs={programs} /> : <p className="empty-state">No programmes are currently published. Please contact C21 for verified information.</p>}</main></SiteFrame>;
  }
  if (path === "resources") {
    const resources = await listResources();
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">Learn and share</p><h1>Resources</h1><p>Accessible educational information published by C21.</p></div>{resources.length ? <div className="card-grid">{resources.map((resource) => <article className="content-card" key={resource.slug}><h2>{resource.title}</h2><p>{resource.summary}</p><Link className="text-link" href={`/resources/${resource.slug}`}>Read resource <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">No resources are currently published. Please contact C21 if you need information.</p>}</main></SiteFrame>;
  }
  if (path === "faq") {
    const rawFaqs = await getPublishedSetting("faqs");
    const faqSchema = z.object({ items: z.array(z.object({ question: z.string().min(1).max(250), answer: z.string().min(1).max(1000) })).max(30) });
    const parsedFaqs = rawFaqs == null ? null : faqSchema.safeParse(rawFaqs);
    if (parsedFaqs && !parsedFaqs.success) throw new Error("Published FAQ content is invalid and requires administrator review.");
    const items = parsedFaqs?.success ? parsedFaqs.data.items : [];
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">Helpful information</p><h1>Frequently asked questions</h1><p>Answers published by C21. Contact the team if you need more information.</p></div>{items.length ? <div className="faq-list">{items.map((item, index) => <details key={`${item.question}-${index}`}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div> : <p className="empty-state">No frequently asked questions are currently published.</p>}<PublishedSections route="/faq" /></main></SiteFrame>;
  }
  if (segments[0] === "resources" && segments.length === 2) {
    const resource = await getResource(segments[1]);
    if (!resource) notFound();
    return <SiteFrame><main id="main" className="page-main article-main"><p className="eyebrow">C21 resource</p><h1>{resource.title}</h1><p className="lead">{resource.summary}</p><div className="story-body">{resource.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></main></SiteFrame>;
  }
  if (path === "stories" || path === "events") {
    const items = path === "stories" ? await listStories() : await listEvents();
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">C21 community</p><h1>{path === "stories" ? "Stories" : "Events"}</h1><p>{path === "stories" ? "Perspectives from our community, published with consent." : "Upcoming event dates and times are shown in Africa/Lagos time."}</p></div>{items.length ? <div className="card-grid">{items.map((item) => <article className="content-card" key={item.slug}><span className="badge">{item.category}</span><h2>{item.title}</h2><p>{"summary" in item ? item.summary : item.description}</p><Link className="text-link" href={`/${path}/${item.slug}`}>View details <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">{path === "stories" ? "No stories are currently published. New stories will appear only after appropriate consent and editorial approval." : "No upcoming events are currently published. Please contact C21 for current information."}</p>}</main></SiteFrame>;
  }
  const page = pageCopy[path];
  const cmsPage = await getPublishedPage(path);
  if (cmsPage) return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">C21</p><h1>{cmsPage.title}</h1><p>{cmsPage.description}</p></div>{cmsPage.sections.map((section, index) => <section className="cms-section" key={`${section.section_type}-${index}`}>{section.heading && <h2>{section.heading}</h2>}{section.body.split(/\n{2,}/).map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}{section.media && <figure><Image src={section.media.url} alt={section.media.decorative ? "" : section.media.alt} width={1000} height={650} unoptimized /><figcaption>{section.media.caption}</figcaption></figure>}</section>)}</main></SiteFrame>;
  if (!page && !labels[path]) notFound();
  const title = page?.title ?? labels[path];
  const copy = page?.description ?? (path === "volunteer" ? "Share your time and skills to support a more inclusive community. Tell us how you would like to get involved." : "Contact C21 to explore ways to work together.");
  const withForm = ["contact", "volunteer", "partner"].includes(path);
  return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">{page?.eyebrow ?? "Get involved"}</p><h1>{title}</h1><p>{copy}</p></div>
    {page?.points && <div className="info-grid">{page.points.map((point) => <article className="info-card" id={point === "Our mission" ? "mission" : point === "Governance and transparency" ? "governance" : undefined} key={point}><span className="card-icon" aria-hidden="true">✳</span><h2>{point}</h2><p>{path === "faq" ? "For personal guidance, please contact the C21 team." : "Learn more by contacting the foundation."}</p></article>)}</div>}
    {withForm && <div className="form-layout"><div><h2>{path === "volunteer" ? "Volunteer enquiry" : path === "partner" ? "Partnership enquiry" : "Send us a message"}</h2><p>We will use your details only to respond to your request. Please avoid sharing sensitive personal or medical information.</p></div><ContactForm kind={path === "volunteer" ? "volunteer" : "inquiry"} /></div>}
    {path === "stories" && <Link className="button button-primary" href="/contact">Share a story</Link>}
    <PublishedSections route={`/${path}`} />
  </main></SiteFrame>;
}
