import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { getSiteUrl } from "@/lib/site-url";
import Script from "next/script"
import { SiteErrorProvider } from "./components/SiteErrorProvider";

const themeScript = `(()=>{try{const mode=localStorage.getItem("c21-theme")||"system";const dark=mode==="dark"||(mode==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";const scale=localStorage.getItem("c21-font-scale");if(["100%","112.5%","125%"].includes(scale||""))document.documentElement.style.fontSize=scale}catch{document.documentElement.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: "Chromosome 21 Down Syndrome Care Foundation", template: "%s | Chromosome 21 Down Syndrome Care Foundation" },
  description: "Every ability deserves opportunity. Learn about Chromosome 21 Down Syndrome Care Foundation, inclusive programmes and ways to get involved.",
  openGraph: { type: "website", siteName: "Chromosome 21 Down Syndrome Care Foundation", title: "Chromosome 21 Down Syndrome Care Foundation", description: "Every ability deserves opportunity." },
  twitter: { card: "summary_large_image", title: "Chromosome 21 Down Syndrome Care Foundation", description: "Every ability deserves opportunity." },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const siteUrl = getSiteUrl();
  const organization = {
    "@context": "https://schema.org",
    "@type": ["NGO", "Organization"],
    name: "Chromosome 21 Down Syndrome Care Foundation",
    description: "Every ability deserves opportunity.",
    url: siteUrl,
    logo: `${siteUrl}/c21-logo.png`,
  };
  return <html lang="en"><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
{process.env.NODE_ENV === "production" &&
  process.env.NEXT_PUBLIC_CLOUDFLARE_BEACON_TOKEN && (
    <Script
      src="https://static.cloudflareinsights.com/beacon.min.js"
      strategy="afterInteractive"
      data-cf-beacon={JSON.stringify({
        token: process.env.NEXT_PUBLIC_CLOUDFLARE_BEACON_TOKEN,
      })}
    />
  )}

<body>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization).replaceAll("<", "\\u003c") }} />
    <SiteErrorProvider>{children}</SiteErrorProvider>
  </body></html>;
}
