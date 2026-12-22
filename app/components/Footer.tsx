import Link from "next/link";
import { Brand } from "./Brand";
import { parseSectionContent, sectionDefaults } from "@/lib/cms-sections";
import { getPublishedSections } from "@/lib/public-content";

export async function Footer() {
  const published = (await getPublishedSections("*")).find((section) => section.type === "footer");
  const footer = (published ? parseSectionContent("footer", published.content).content : sectionDefaults.footer) as typeof sectionDefaults.footer;
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-about"><Link href="/" aria-label="C21 home"><Brand /></Link><p>{footer.tagline}</p></div>
      {footer.columns.map((column) => <div key={column.heading}><h2>{column.heading}</h2>{column.links.map((link) => link.href.startsWith("/") ? <Link key={link.href + link.label} href={link.href}>{link.label}</Link> : <a key={link.href + link.label} href={link.href} rel="noopener noreferrer">{link.label}</a>)}</div>)}
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} C21 Down Syndrome Care Foundation</span><Link href="/admin">Administration</Link></div>
  </footer>;
}
