export const pageCopy: Record<string, { title: string; eyebrow: string; description: string; points?: string[] }> = {
  about: { title: "About C21", eyebrow: "Who we are", description: "Chromosome 21 Down Syndrome Care Foundation works toward a more inclusive world for people with Down syndrome and their families.", points: ["Our mission", "Our story", "Governance and transparency"] },
  resources: { title: "Resources", eyebrow: "Learn and share", description: "Accessible, plain-language information for families, educators and community members. Information here is educational and is not a substitute for professional advice.", points: ["Getting started", "Inclusive education", "Family and community support"] },
  "get-involved": { title: "Get involved", eyebrow: "Join our community", description: "Help build a more inclusive community through volunteering, partnership and sharing our work.", points: ["Volunteer your time", "Partner with C21", "Support our mission"] },
  partner: { title: "Partner with us", eyebrow: "Working together", description: "Organisations and community groups can contact us to explore opportunities to support inclusion." },
  contact: { title: "Contact us", eyebrow: "We’re here to listen", description: "Send a message to the C21 team. Please do not include medical records or sensitive information about a child." },
  faq: { title: "Frequently asked questions", eyebrow: "Helpful information", description: "Have a question? Contact our team if you need information that is not covered here.", points: ["How can I learn about available support?", "How can I volunteer or partner with C21?", "How can I update or withdraw a consent?"] },
  privacy: { title: "Privacy notice", eyebrow: "Draft — legal review required", description: "This draft explains the intended privacy approach. It is not legal advice and must be reviewed and approved by C21’s data protection and legal leads before publication.", points: ["Collect only information needed to respond to a request", "Protect family and donor information with access controls", "Contact C21 to request access, correction, or withdrawal of consent", "Retention periods and legal bases require owner and legal review"] },
  terms: { title: "Terms and conditions", eyebrow: "Draft — legal review required", description: "This draft is not approved legal advice. C21 must obtain legal review and owner sign-off before publication.", points: ["Use this website respectfully and lawfully", "Content is informational and not professional medical advice", "Contact C21 with questions about these draft terms"] },
  accessibility: { title: "Accessibility", eyebrow: "Access for everyone", description: "We aim to make this website usable with keyboard navigation, assistive technology and responsive text. Please contact us if you encounter a barrier." },
  safeguarding: { title: "Safeguarding", eyebrow: "Safety and dignity", description: "C21 is committed to treating every person with dignity and protecting children and adults at risk. This website does not collect sensitive health details through general enquiries.", points: ["Seek guardian permission before sharing a child’s personal story or image", "Report a safeguarding concern through C21’s approved safeguarding channel", "Safeguarding procedures require formal owner approval before publication"] },
};

export const designSheetPrograms = [
  { slug: "inclusive-learning-support", title: "Inclusive Learning Support", category: "Inclusive education" },
  { slug: "therapy-and-development", title: "Therapy & Development", category: "Health & therapy" },
  { slug: "family-support-sessions", title: "Family Support Sessions", category: "Family support" },
].map((program) => ({
  ...program,
  summary: "Programme details, eligibility and current availability must be confirmed by C21.",
  description: "This programme label appears in the owner-approved UI design sheet. Contact C21 to confirm whether it is currently offered and to request verified details.",
  availability: "To be confirmed",
}));

export const adminSections = ["Pages", "Programmes", "Events", "Stories", "Resources", "Media", "Donation tiers", "Enrolments", "Donors", "Consent", "Email templates", "Audit logs", "Roles & access"];
