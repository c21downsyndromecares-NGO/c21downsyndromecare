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

// Built-in headings used by pages that have their own templates. Shared so the admin "live now" panel shows exactly what visitors see.
export const fixedHeroCopy: Record<string, { title: string; description: string }> = {
  "/": { title: "Chromosome 21 Down Syndrome Care Foundation", description: "Published information about C21 and its work will appear here." },
  "/programs": { title: "Our programs", description: "Explore C21’s published programme information." },
  "/resources": { title: "Resources", description: "Accessible educational information published by C21." },
  "/stories": { title: "Stories", description: "Perspectives from our community, published with consent." },
  "/events": { title: "Events", description: "Upcoming event dates and times are shown in Africa/Lagos time." },
  "/faq": { title: "Frequently asked questions", description: "Answers published by C21. Contact the team if you need more information." },
  "/donate": { title: "Support our mission", description: "Your generosity supports C21’s work. Contributions are processed by Paystack." },
  "/volunteer": { title: "Volunteer", description: "Share your time and skills to support a more inclusive community. Tell us how you would like to get involved." },
};
