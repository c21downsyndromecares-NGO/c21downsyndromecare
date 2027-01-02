import { SectionView } from "./SectionView";
import { hasPublicContent } from "@/lib/section-content";
import { getPublishedSections } from "@/lib/public-content";
import { isYouTubeVideoReachable, parseYouTubeId } from "@/lib/youtube";

// Renders published, consent-verified extra sections for a route. Hero, header and footer are applied by their own components.
export async function PublishedSections({ route, include }: { route: string; include?: string[] }) {
  const sections = (await getPublishedSections(route)).filter((section) =>
    !["hero", "header_nav", "footer"].includes(section.type)
    && (!include || include.includes(section.key))
    && hasPublicContent(section.type, section.content, section.media)
  );
  const reachable = await Promise.all(sections.map(async (section) => {
    if (section.type !== "video") return true;
    const id = parseYouTubeId((section.content as { youtubeUrl: string }).youtubeUrl);
    return id ? isYouTubeVideoReachable(id) : false;
  }));
  return <>{sections.map((section, index) => <SectionView key={section.key} type={section.type} content={section.content} media={section.media} videoReachable={reachable[index]} />)}</>;
}
