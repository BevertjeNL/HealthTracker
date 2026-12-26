import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { LiveCoachRefresh } from "@/components/LiveCoachRefresh";
import { PullToRefresh } from "@/components/PullToRefresh";
import { splashStartupImages } from "@/lib/splash-screens";
import { hasAuthenticatedSession } from "@/lib/session-server";
import "./globals.css";
import "./pulse.css";
import "./ios.css";
import "./dark.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pulse | Jouw hardloopcoach",
  applicationName: "Pulse",
  description: "Persoonlijke hardloopcoach met Strava-runanalyse en Apple Health-herstelcontext.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      {
        url: "/favicon.ico?v=2",
        sizes: "16x16 32x32 48x48",
        type: "image/x-icon",
      },
      {
        url: "/icons/icon.svg?v=2",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: {
      url: "/apple-touch-icon.png?v=2",
      sizes: "180x180",
      type: "image/png",
    },
    other: [
      {
        rel: "mask-icon",
        url: "/safari-pinned-tab.svg?v=2",
        color: "#183e2e",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Pulse",
    statusBarStyle: "default",
    startupImage: splashStartupImages(),
  },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};

// Light and dark follow the system setting; the status bar colour must match the page background of each.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1412" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const authenticated = await hasAuthenticatedSession();

  return (
    <html
      lang="nl"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {authenticated && <LiveCoachRefresh />}
        {authenticated && <PullToRefresh />}
        {children}
      </body>
    </html>
  );
}
