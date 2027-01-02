import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFrame } from "@/components/SiteFrame";
import { getStory } from "@/lib/public-content";
import { eyebrow, lead } from "@/lib/ui-classes";
import { articleMain, pageMain } from "@/lib/page-classes";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { slug } = await params; const story = await getStory(slug); return { title: story?.title ?? "Story" }; }
export default async function StoryPage({ params }: Props) {
  const { slug } = await params; const story = await getStory(slug); if (!story) notFound();
  return <SiteFrame><main id="main-content" tabIndex={-1} className={`${pageMain} ${articleMain}`}><p className={eyebrow}>{story.category} · Published with consent</p><h1>{story.title}</h1><p className={lead}>{story.summary}</p><div className="story-body">{story.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></main></SiteFrame>;
}
