import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk, STIX_Two_Text } from "next/font/google";
import { Sign } from "@/components/pencil";
import { DESCRIPTION, SITE_NAME, TAGLINE, TOOL_NAME } from "@/lib/site";
import { StartOffline } from "@/components/start-offline";
import "./globals.css";

// Both fonts are saved with the site when it is built. Visitors never contact a font company.
const serif = STIX_Two_Text({ subsets: ["latin", "latin-ext"], variable: "--font-serif", display: "swap" });
const sans = Schibsted_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });

// On Vercel this is the real address of the site, and it changes by itself when a domain is added.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const title = `${TOOL_NAME}: ${TAGLINE}`;
export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: { default: `${title} | ${SITE_NAME}`, template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { title, description: DESCRIPTION, siteName: SITE_NAME, type: "website", images: [{ url: "/share.png", width: 1200, height: 630, alt: title }] },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: TOOL_NAME },
};
export const viewport: Viewport = { themeColor: "#e9eef3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <header className="mast">
          {/* A full load, so the logo also clears a paper that is open. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="brand"><Sign /> {SITE_NAME}</a>
          <span className="tool">{TOOL_NAME}</span>
        </header>
        <main>{children}</main>
        <footer>
          <p>Built by <a href="https://badar-hossain.me/" rel="noopener">Badar Hossain</a></p>
          <a href="https://ravenence.com" rel="noopener" className="logo">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing, so there is nothing to optimise */}
            <img src="/ravenence.svg" width={114} height={22} alt="Ravenence" />
          </a>
          <p><a href="/privacy">Privacy</a></p>
        </footer>
        <StartOffline />
      </body>
    </html>
  );
}
