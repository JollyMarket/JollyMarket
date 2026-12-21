import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { BRAND_HEX } from "@/lib/brand-colors";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "opsz"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://jollymarket.fyi";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "JollyMarket — private prediction markets for friends", template: "%s · JollyMarket" },
  description:
    "Create a private Jolly, invite your people, and trade on the questions you argue about. Everyone starts with 100 tokens; prices are probabilities.",
  applicationName: "JollyMarket",
  openGraph: { siteName: "JollyMarket", type: "website" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND_HEX.light["--brand-cream"] },
    { media: "(prefers-color-scheme: dark)", color: BRAND_HEX.dark["--brand-cream"] },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
