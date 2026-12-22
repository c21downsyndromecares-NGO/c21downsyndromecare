import Link from "next/link";
import { Brand } from "./Brand";

export function Footer() {
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-about"><Link href="/" aria-label="C21 home"><Brand /></Link><p>Every ability deserves opportunity.</p></div>
      <div><h2>Explore</h2><Link href="/about">About</Link><Link href="/programs">Programs</Link><Link href="/stories">Stories</Link><Link href="/events">Events</Link></div>
      <div><h2>Get involved</h2><Link href="/volunteer">Volunteer</Link><Link href="/partner">Partner with us</Link><Link href="/donate">Donate</Link><Link href="/contact">Contact</Link></div>
      <div><h2>Policies</h2><Link href="/privacy">Privacy notice</Link><Link href="/terms">Terms</Link><Link href="/accessibility">Accessibility</Link><Link href="/safeguarding">Safeguarding</Link></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} C21 Down Syndrome Care Foundation</span><Link href="/admin">Administration</Link></div>
  </footer>;
}
