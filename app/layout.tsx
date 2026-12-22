import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://c21downsyndromcares.org"),
  title: { default: "C21 Down Syndrome Care Foundation", template: "%s | C21 Down Syndrome Care Foundation" },
  description: "Every ability deserves opportunity. Learn about C21 Down Syndrome Care Foundation, inclusive programmes and ways to get involved.",
  robots: { index: true, follow: true },
  icons: { icon: "/c21-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
