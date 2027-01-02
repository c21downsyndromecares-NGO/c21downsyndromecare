import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/ContactForm";
import { SiteFrame } from "@/components/SiteFrame";
import { getProgram } from "@/lib/public-content";
import { eyebrow, programDetail } from "@/lib/ui-classes";
import { notice, pageHeading, pageMain } from "@/lib/page-classes";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const program = await getProgram(slug);
  return { title: program?.title ?? "Program" };
}
export default async function ProgramPage({ params }: Props) {
  const { slug } = await params;
  const program = await getProgram(slug);
  if (!program) notFound();
  return <SiteFrame><main id="main-content" tabIndex={-1} className={pageMain}><div className={pageHeading}><p className={eyebrow}>{program.category} · {program.availability}</p><h1>{program.title}</h1><p>{program.description}</p></div><div className={programDetail.layout}><section><h2>About this programme</h2><p>{program.summary}</p><h2>Availability</h2>  <p>Contact Chromosome 21 Down Syndrome Care Foundation to confirm current availability, eligibility and any next steps. No enrolment is confirmed by submitting an enquiry.</p><p className={notice}>Please do not submit medical details, diagnoses or other sensitive child-related information in this form.</p></section><section><h2>Enquire about this programme</h2><ContactForm kind="enrollment" programSlug={program.slug} /></section></div></main></SiteFrame>;
}
