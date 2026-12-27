import { siteConfig } from "../../lib/site-config";

function SocialIcon({ name }: { name: (typeof siteConfig.socials)[number]["name"] }) {
  if (name === "X") {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><path d="M18.244 2.25h3.308l-7.227 8.26L22.5 21.75h-6.66l-5.213-6.817-5.964 6.817H1.355l7.73-8.835L1.5 2.25h6.828l4.713 6.231 5.203-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117l11.966 15.644Z" /></svg>;
  }
  if (name === "Facebook") {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><path d="M22 12.06C22 6.504 17.523 2 12 2S2 6.504 2 12.06c0 5.022 3.657 9.184 8.438 9.94v-7.03H7.898v-2.91h2.54V9.844c0-2.522 1.493-3.915 3.777-3.915 1.094 0 2.238.197 2.238.197v2.477h-1.261c-1.242 0-1.629.776-1.629 1.572v1.885h2.773l-.443 2.91h-2.33v7.03C18.343 21.244 22 17.082 22 12.06Z" /></svg>;
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.25-2.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" /></svg>;
}

export function SocialLinks({ className = "" }: { className?: string }) {
  return <nav className={`flex flex-wrap items-center gap-2 ${className}`} aria-label="Official social media">
    {siteConfig.socials.map((social) => <a key={social.name} href={social.href} target="_blank" rel="noopener noreferrer" aria-label={social.label} title={social.label} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-current text-white"><SocialIcon name={social.name} /></a>)}
  </nav>;
}
