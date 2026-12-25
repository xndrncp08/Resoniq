import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { auth } from "@/auth";
import { cookies } from "next/headers";
import SessionProvider from "@/components/providers/SessionProvider";
import { ConsentProvider } from "@/components/consent/Consent";
import ErrorReporter from "@/components/app/ErrorReporter";
import { CONSENT_COOKIE, parseConsent } from "@/lib/consent";

// One variable family with a width axis (see globals.css). Bundled so builds work offline and font-src stays 'self'.
const archivo = localFont({
  src: "../public/fonts/archivo-latin.woff2",
  weight: "100 900",
  variable: "--font-archivo",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const viewport: Viewport = {
  themeColor: "#141210",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: { default: "Resoniq: find your sound, make music together", template: "%s — Resoniq" },
  description:
    "A home for musicians: practice with a metronome and audio loops, discover tones, share your progress and find people to make music with. Any instrument. Any setup.",
  metadataBase: new URL(process.env.AUTH_URL ?? "http://localhost:3000"),
  openGraph: { siteName: "Resoniq", images: ["/brand/og-studio.jpg"] },
  // Large previews on X/Bluesky/Slack; page-level openGraph images are reused for the card.
  twitter: { card: "summary_large_image" },
  icons: { icon: [{ url: "/brand/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.ico", sizes: "any" }], apple: "/brand/app-icon-180.png" },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, jar] = await Promise.all([auth(), cookies()]);
  // Read on the server so a returning visitor never sees the banner flash.
  const consent = parseConsent(jar.get(CONSENT_COOKIE)?.value);

  return (
    <html lang="en" suppressHydrationWarning className={archivo.variable}>
      <body className="antialiased selection:bg-ink selection:text-bg">
        <SessionProvider session={session}>
          <a href="#main" className="sr-only z-[100] rounded-md bg-ink px-4 py-2 text-bg focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
            Skip to content
          </a>
          <ErrorReporter />
          <ConsentProvider initial={consent}>{children}</ConsentProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
