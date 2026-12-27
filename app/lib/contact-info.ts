import { siteConfig } from "../../lib/site-config";

// Public contact details supplied by C21 for parity with the existing website.
export const contactInfo = {
  location: "Lagos, Nigeria",
  phones: [
    { label: "+234 803 9518 058", href: "tel:+2348039518058" },
    { label: "+234 703 3691 388", href: "tel:+2347033691388" },
  ],
  emails: [siteConfig.emails.general, siteConfig.emails.projects, "c21downsyndromecares@gmail.com"],
  hours: ["Monday – Friday: 9am – 6pm", "Weekends: 10:30am – 6pm"],
} as const;

export const heroSublines = [
  "Support our mission",
  "Every chromosome matters.",
  "Love creates possibilities.",
  "Inclusion is not a favor — it's a right.",
  "Join the movement for compassionate inclusion",
  "Celebrating uniqueness, embracing love",
  "Become a volunteer",
  "We see ability, not disability",
  "Sponsor a child with Down syndrome",
] as const;

export const homePillars = [
  "Inclusive Education", "Health & Therapy", "Family Support", "Community Inclusion", "Global Partnership", "Advocacy & Awareness",
] as const;
