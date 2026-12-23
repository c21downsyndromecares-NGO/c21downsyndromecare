import { VolunteerCarousel } from "./VolunteerCarousel";
import { listVolunteerProfiles } from "@/lib/public-content";

export async function VolunteersSection() {
  const volunteers = await listVolunteerProfiles();
  return <section className="section section-volunteers" aria-labelledby="volunteers-heading">
    <div className="section-heading"><p className="eyebrow">Meet the heart of our mission</p><h2 id="volunteers-heading">Our volunteers</h2></div>
    <VolunteerCarousel volunteers={volunteers} />
  </section>;
}
