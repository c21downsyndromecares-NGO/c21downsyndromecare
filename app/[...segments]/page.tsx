import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/ContactForm";
import { ProgramFilters } from "@/components/ProgramFilters";
import { SiteFrame } from "@/components/SiteFrame";
import { pageCopy } from "@/lib/content";
import { listEvents, listPrograms, listStories } from "@/lib/public-content";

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
  return {
    title: pageCopy[path]?.title ?? labels[path] ?? path,
    ...(pageCopy[path]?.eyebrow.includes("Draft") ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ContentPage({ params }: Props) {
  const { segments } = await params;
  const path = segments.join("/");
  if (path === "admin") notFound();
  if (path === "programs") {
    const programs = await listPrograms();
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">Discover</p><h1>Our programs</h1><p>Explore C21’s areas of support. Availability and enrolment are confirmed by the foundation.</p>{!process.env.NEXT_PUBLIC_SUPABASE_URL && <p className="notice">These programme labels come from the approved design sheet; C21 must confirm current offerings and details before publication.</p>}</div><ProgramFilters programs={programs} /></main></SiteFrame>;
  }
  if (path === "stories" || path === "events") {
    const items = path === "stories" ? await listStories() : await listEvents();
    return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">C21 community</p><h1>{path === "stories" ? "Stories" : "Events"}</h1><p>{path === "stories" ? "Perspectives from our community, published with consent." : "Upcoming event dates and times are shown in Africa/Lagos time."}</p></div>{items.length ? <div className="card-grid">{items.map((item) => <article className="content-card" key={item.slug}><span className="badge">{item.category}</span><h2>{item.title}</h2><p>{"summary" in item ? item.summary : item.description}</p><Link className="text-link" href={`/${path}/${item.slug}`}>View details <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">{path === "stories" ? "No stories are currently published. New stories will appear only after appropriate consent and editorial approval." : "No upcoming events are currently published. Please contact C21 for current information."}</p>}</main></SiteFrame>;
  }
  const page = pageCopy[path];
  if (!page && !labels[path]) notFound();
  const title = page?.title ?? labels[path];
  const copy = page?.description ?? (path === "volunteer" ? "Share your time and skills to support a more inclusive community. Tell us how you would like to get involved." : "Contact C21 to explore ways to work together.");
  const withForm = ["contact", "volunteer", "partner"].includes(path);
  return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">{page?.eyebrow ?? "Get involved"}</p><h1>{title}</h1><p>{copy}</p></div>
    {page?.points && <div className="info-grid">{page.points.map((point) => <article className="info-card" id={point === "Our mission" ? "mission" : point === "Governance and transparency" ? "governance" : undefined} key={point}><span className="card-icon" aria-hidden="true">✳</span><h2>{point}</h2><p>{path === "faq" ? "For personal guidance, please contact the C21 team." : "Learn more by contacting the foundation."}</p></article>)}</div>}
    {withForm && <div className="form-layout"><div><h2>{path === "volunteer" ? "Volunteer enquiry" : path === "partner" ? "Partnership enquiry" : "Send us a message"}</h2><p>We will use your details only to respond to your request. Please avoid sharing sensitive personal or medical information.</p></div><ContactForm kind={path === "volunteer" ? "volunteer" : "inquiry"} /></div>}
    {path === "stories" && <Link className="button button-primary" href="/contact">Share a story</Link>}
  </main></SiteFrame>;
}
