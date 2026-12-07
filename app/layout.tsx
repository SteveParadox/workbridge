import type { Metadata } from "next";
import { siteOrigin } from "@/lib/seo";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { SiteChrome } from "@/components/SiteChrome";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter"
});

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: {
    default:
      "WorkBridge Consulting and Staffing NG Solutions Enterprise | Reliable Staffing & Workforce Solutions in Nigeria",
    template: "%s | WorkBridge Consulting and Staffing NG Solutions Enterprise"
  },
  description:
    "WorkBridge Consulting and Staffing NG Solutions Enterprise connects businesses in Nigeria with reliable, pre-screened and job-ready staff across multiple roles and sectors.",
  openGraph: {
    title:
      "WorkBridge Consulting and Staffing NG Solutions Enterprise | Reliable Staffing & Workforce Solutions in Nigeria",
    description:
      "Professional staffing and workforce placement for businesses in Nigeria.",
    siteName: "WorkBridge Consulting and Staffing NG Solutions Enterprise",
    locale: "en_NG",
    type: "website"
  },
  robots: {
    index: true,
    follow: true
  },
  icons: {
    icon: [
      { url: "/favicon_io/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon_io/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon_io/favicon.ico", rel: "shortcut icon" }
    ],
    apple: "/favicon_io/apple-touch-icon.png"
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
      : undefined
  },
  manifest: "/favicon_io/site.webmanifest"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-NG" className={inter.variable}>
      <body>
        <SiteChrome before={<Navbar />} after={<><Footer /><WhatsAppButton /><Analytics /></>}>
          {children}
        </SiteChrome>
      </body>
    </html>
  );
}
