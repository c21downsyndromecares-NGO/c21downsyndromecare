import { getSiteUrl } from "@/lib/site-url";
import { contactInfo } from "@/lib/contact-info";

export const dynamic = "force-dynamic";

export function GET() {
  const siteUrl = getSiteUrl();
  const body = `# Chromosome 21 Down Syndrome Care Foundation

> The foundation works to foster inclusion and support people with Down syndrome and their families. Explore published programmes and contact the team in ${contactInfo.location} at ${contactInfo.phones[0].label} or via the [contact page](${siteUrl}/contact).

## About and information

- [Home](${siteUrl}/): An introduction to the foundation and its work.
- [About](${siteUrl}/about): The foundation's mission and story.
- [Projects](${siteUrl}/projects): Published programmes and projects.
- [Articles](${siteUrl}/articles): Published community stories and articles.
- [FAQ](${siteUrl}/faq): Frequently asked questions.
- [Search](${siteUrl}/search): Search the website.

## Get involved

- [Volunteer](${siteUrl}/volunteer): Learn about volunteering.
- [Donate](${siteUrl}/donate): Support the foundation's work.
- [Contact](${siteUrl}/contact): Contact details and enquiry form.

## Policies and resources

- [Resources](${siteUrl}/resources): Published information and resources.
- [Privacy](${siteUrl}/privacy): Privacy information.
- [Terms](${siteUrl}/terms): Website terms.
- [Safeguarding](${siteUrl}/safeguarding): Safeguarding information.
`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
