import { SectionView } from "./SectionView";
import { getPublishedSections } from "@/lib/public-content";

// Renders published, consent-verified extra sections for a route. Hero, header and footer are applied by their own components.
export async function PublishedSections({ route }: { route: string }) {
  const sections = (await getPublishedSections(route)).filter((section) => !["hero", "header_nav", "footer"].includes(section.type));
  return <>{sections.map((section) => <SectionView key={section.key} type={section.type} content={section.content} media={section.media} />)}</>;
}
