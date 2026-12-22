import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/ContactForm";
import { SiteFrame } from "@/components/SiteFrame";
import { designSheetPrograms } from "@/lib/content";
import { getProgram } from "@/lib/public-content";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const program = await getProgram(slug) ?? (!process.env.NEXT_PUBLIC_SUPABASE_URL ? designSheetPrograms.find((item) => item.slug === slug) ?? null : null);
  return { title: program?.title ?? "Program" };
}
export default async function ProgramPage({ params }: Props) {
  const { slug } = await params;
  const program = await getProgram(slug) ?? (!process.env.NEXT_PUBLIC_SUPABASE_URL ? designSheetPrograms.find((item) => item.slug === slug) ?? null : null);
  if (!program) notFound();
  return <SiteFrame><main id="main" className="page-main"><div className="page-heading"><p className="eyebrow">{program.category} · {program.availability}</p><h1>{program.title}</h1><p>{program.description}</p></div><div className="program-detail"><section><h2>About this programme</h2><p>{program.summary}</p><h2>Availability</h2><p>Contact C21 to confirm current availability, eligibility and any next steps. No enrolment is confirmed by submitting an enquiry.</p><p className="notice">Please do not submit medical details, diagnoses or other sensitive child-related information in this form.</p></section><section><h2>Enquire about this programme</h2><ContactForm kind="enrollment" programSlug={program.slug} /></section></div></main></SiteFrame>;
}
