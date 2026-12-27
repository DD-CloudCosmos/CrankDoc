import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppFrame } from "@/components/AppFrame";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { InstallPrompt } from "@/components/InstallPrompt";
import { Analytics } from "@/components/Analytics";
import { JsonLd } from "@/components/JsonLd";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { siteOrigin,isIndexable } from "@/lib/siteOrigin";
import { connection } from "next/server";
import { getNativeIdentityConfig } from "@/lib/gcp/identity-config";
import { getLegalRegisteredOffice,getReviewedTermsDate } from "@/lib/gcp/legal-notice";
import { vinLookupEnabled } from "@/lib/gcp/vin-lookup";
import { generateWebApplicationSchema } from "@/lib/structuredData";

// Inter is only the fallback: Apple devices render the system font (SF Pro) first.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: 'CrankDoc — Motorcycle Diagnostic Troubleshooting',
    template: '%s | CrankDoc',
  },
  description: 'Step-by-step motorcycle diagnostic troubleshooting guides for Honda, Yamaha, Kawasaki, Harley-Davidson, and BMW. Interactive decision trees, DTC code lookup, VIN decoder, and service intervals.',
  metadataBase: new URL(siteOrigin()),
  openGraph: {
    title: 'CrankDoc — Motorcycle Diagnostic Troubleshooting',
    description: 'Interactive diagnostic decision trees for motorcycle mechanics',
    url: siteOrigin(),
    siteName: 'CrankDoc',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'CrankDoc',
    description: 'Motorcycle diagnostic troubleshooting guides',
  },
  robots: { index: isIndexable(), follow: isIndexable() },
  manifest: '/manifest.json',
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
  },
  icons: {
    apple: '/icons/apple-touch-icon.png',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const native=process.env.NEXT_PUBLIC_CRANKDOC_HOSTING==="google";
  // Native account/legal controls are runtime-only; never bake stale availability
  // into the cached landing page or send private runtime values to the client.
  if(native)await connection();
  return (
    <html lang="en" className={inter.variable}>
      <body
        className="antialiased bg-background text-foreground"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[12px] focus:bg-inverse focus:px-4 focus:py-2 focus:text-inverse-foreground"
        >
          Skip to main content
        </a>
        <JsonLd data={generateWebApplicationSchema()} />
        <OfflineIndicator />
        <AppFrame accountsEnabled={!native||Boolean(getNativeIdentityConfig())} legalNoticeEnabled={Boolean(getLegalRegisteredOffice())} termsEnabled={Boolean(getReviewedTermsDate())} vinEnabled={vinLookupEnabled()}>{children}</AppFrame>
        <InstallPrompt />
        <ServiceWorkerRegistration />
        {process.env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'&&<Analytics />}
      </body>
    </html>
  );
}
