import { VolunteerCarousel } from "./VolunteerCarousel";
import { listVolunteerProfiles } from "@/lib/public-content";
import { section, sectionHeading } from "@/lib/layout-classes";
import { eyebrow } from "@/lib/ui-classes";

export async function VolunteersSection() {
  const volunteers = await listVolunteerProfiles();
  if (!volunteers.length) return null;
  return <section className={section} aria-labelledby="volunteers-heading">
    <div className={sectionHeading}><p className={eyebrow}>Meet the heart of our mission</p><h2 id="volunteers-heading">Our volunteers</h2></div>
    <VolunteerCarousel volunteers={volunteers} />
  </section>;
}
