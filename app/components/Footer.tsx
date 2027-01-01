import Link from "next/link";
import { Brand } from "./Brand";
import { NewsletterForm } from "./NewsletterForm";
import { PrivacySettingsButton } from "./SettingsControls";
import { parseSectionContent, sectionDefaults } from "@/lib/cms-sections";
import { contactInfo } from "@/lib/contact-info";
import { getPublishedSections } from "@/lib/public-content";
import { SocialLinks } from "./SocialLinks";
import { getSiteConfig } from "@/lib/public-site-config.server";

const columns = "[&>div:not(:first-child)]:flex [&>div:not(:first-child)]:flex-col [&>div:not(:first-child)]:items-start [&>div:not(:first-child)]:gap-2";
const heading = "mt-[5px] mb-2.5 text-base tracking-normal text-white";
const linkClass = "inline-flex min-h-11 items-center text-[.92rem] text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
const about = "text-[#e0e5ea]";
const contactLine = "m-0 text-[.92rem] text-[#e0e5ea]";

export async function Footer() {
  const [sections, siteConfig] = await Promise.all([getPublishedSections("*"), getSiteConfig()]);
  const published = sections.find((section) => section.type === "footer");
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
  return <footer className="bg-(--footer-surface) px-6 pt-[52px] pb-[18px] max-[768px]:pb-[172px] max-[1279px]:pr-16 text-white">
    <div className={`mx-auto grid w-[min(100%,var(--content-width))] grid-cols-1 gap-7 pb-10 max-[768px]:gap-x-[18px] max-[768px]:gap-y-[26px] min-[640px]:grid-cols-2 min-[1024px]:grid-cols-5 ${columns}`}>
      <div className="max-[768px]:col-span-full max-[381px]:col-auto">
        <Link href="/" aria-label="Chromosome 21 Down Syndrome Care Foundation home" className="text-white"><Brand footer /></Link>
        <p className={`${about} mt-3.5`}>{footer.tagline}</p>
        <p className={`${about} mt-3.5`}>Chromosome 21 Down Syndrome Care Foundation: join us in our mission to empower individuals with Down syndrome and promote acceptance, understanding, and love.</p>
        <p className="mt-3.5 border-t border-white/25 pt-3 text-[.86rem] text-[#e0e5ea]">Stories and images are shared only with appropriate documented consent and, where relevant, guardian consent.</p>
      </div>
      <div><h2 className={heading}>Explore</h2>{[...explore, ...extras(explore, footer.columns[0])].map((link) => <Link className={linkClass} key={link.href + link.label} href={link.href}>{link.label}</Link>)}</div>
      <div><h2 className={heading}>Get Involved</h2>{[...getInvolved, ...extras(getInvolved, footer.columns[1])].map((link) => <Link className={linkClass} key={link.href + link.label} href={link.href}>{link.label}</Link>)}</div>
      <div><h2 className={heading}>Contact</h2>
        <address className="flex flex-col items-start gap-1 break-words not-italic">
          <p className={contactLine}>{contactInfo.location}</p>
          {contactInfo.phones.map((phone) => <a className={linkClass} key={phone.href} href={phone.href}>{phone.label}</a>)}
          <a className={linkClass} href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>
          {contactInfo.hours.map((line) => <p className={contactLine} key={line}>{line}</p>)}
        </address>
      </div>
      <div><h2 className={heading}>Stay Connected</h2><p className={`${about} mt-0`}>Get Chromosome 21 Down Syndrome Care Foundation updates by email.</p><NewsletterForm /><SocialLinks className="mt-3" /></div>
    </div>
    <div className="mx-auto flex w-[min(100%,var(--content-width))] justify-between gap-2 border-t border-white/25 pt-4 text-[.83rem] text-[#e0e5ea] max-[768px]:flex-col max-[768px]:items-start">
      <nav className="flex flex-wrap gap-x-[22px] gap-y-3" aria-label="Privacy and legal">
        <Link className="inline-flex min-h-11 items-center text-white" href="/privacy">Privacy Policy</Link><Link className="inline-flex min-h-11 items-center text-white" href="/terms">Terms &amp; Conditions</Link><PrivacySettingsButton />
      </nav>
      <span>© {new Date().getFullYear()} Chromosome 21 Down Syndrome Care Foundation</span>
    </div>
  </footer>;
}
