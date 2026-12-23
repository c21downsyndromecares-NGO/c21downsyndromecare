import Link from "next/link";
import { Brand } from "./Brand";
import { NewsletterForm } from "./NewsletterForm";
import { PrivacySettingsButton } from "./SettingsControls";
import { parseSectionContent, sectionDefaults } from "@/lib/cms-sections";
import { contactInfo } from "@/lib/contact-info";
import { getPublishedSections } from "@/lib/public-content";

export async function Footer() {
  const published = (await getPublishedSections("*")).find((section) => section.type === "footer");
  const footer = (published ? parseSectionContent("footer", published.content).content : sectionDefaults.footer) as typeof sectionDefaults.footer;
  const explore = [
    { label: "Home", href: "/" }, { label: "About", href: "/about" }, { label: "Projects", href: "/programs" },
    { label: "Articles", href: "/stories" }, { label: "Resources", href: "/resources" },
  ];
  const getInvolved = [
    { label: "Volunteer", href: "/volunteer" }, { label: "Donate", href: "/donate" },
    { label: "FAQ", href: "/faq" }, { label: "Contact", href: "/contact" },
  ];
  const extras = (required: typeof explore, configured: typeof footer.columns[number] | undefined) =>
    configured?.links.filter((item) => !required.some((link) => link.href === item.href && link.label === item.label)) ?? [];
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-about">
        <Link href="/" aria-label="C21 Down Syndrome Care home"><Brand /></Link>
        <p>{footer.tagline}</p>
        <p>Chromosome 21 Down Syndrome Care: join us in our mission to empower individuals with Down syndrome and promote acceptance, understanding, and love.</p>
        <p className="safeguarding-note">Stories and images are shared only with appropriate documented consent and, where relevant, guardian consent.</p>
      </div>
      <div><h2>Explore</h2>{[...explore, ...extras(explore, footer.columns[0])].map((link) => <Link key={link.href + link.label} href={link.href}>{link.label}</Link>)}</div>
      <div><h2>Get Involved</h2>{[...getInvolved, ...extras(getInvolved, footer.columns[1])].map((link) => <Link key={link.href + link.label} href={link.href}>{link.label}</Link>)}</div>
      <div className="footer-contact"><h2>Contact</h2>
        <address>
          <p>{contactInfo.location}</p>
          {contactInfo.phones.map((phone) => <a key={phone.href} href={phone.href}>{phone.label}</a>)}
          {contactInfo.emails.map((email) => <a key={email} href={`mailto:${email}`}>{email}</a>)}
          {contactInfo.hours.map((line) => <p key={line}>{line}</p>)}
        </address>
      </div>
      <div className="footer-newsletter"><h2>Stay Connected</h2><p>Get C21 Down Syndrome Care updates by email.</p><NewsletterForm /></div>
    </div>
    <div className="footer-bottom">
      <nav className="footer-policy-links" aria-label="Privacy and legal">
        <Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms &amp; Conditions</Link><PrivacySettingsButton />
      </nav>
      <span>© {new Date().getFullYear()} Chromosome 21 Down Syndrome Care</span>
    </div>
  </footer>;
}
