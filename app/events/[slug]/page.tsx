import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/ContactForm";
import { SiteFrame } from "@/components/SiteFrame";
import { getEvent } from "@/lib/public-content";
import { eyebrow, formLayout } from "@/lib/ui-classes";
import { pageHeading, pageMain } from "@/lib/page-classes";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { slug } = await params; const event = await getEvent(slug); return { title: event?.title ?? "Event" }; }
export default async function EventPage({ params }: Props) {
  const { slug } = await params; const event = await getEvent(slug); if (!event) notFound();
  return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>Event · Africa/Lagos</p><h1>{event.title}</h1><p>{event.description}</p>{event.starts_at && <p><strong>{new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(event.starts_at))} WAT</strong></p>}</div><div className={formLayout}><div><h2>Register interest</h2><p>Registration is subject to event availability.</p></div><ContactForm kind="event" eventSlug={event.slug} /></div></main></SiteFrame>;
}
