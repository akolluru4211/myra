import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "../styles/tokens.css";
import "./globals.css";
import "./freelance.css";
import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/lib/toast-context";
import AppShell from "@/components/AppShell";
import OfflineNotice from "@/components/ui/OfflineNotice";

const jetbrainsMono = localFont({
  src: "../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono",
  display: "swap",
  weight: "400 600",
});

// The page CSP uses a per-request nonce, so HTML must render per request.
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#f3f1e8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.edworld.co.in"),
  title: {
    default: "EdWorld Co. — Career & Skills Platform",
    template: "%s — EdWorld Co.",
  },
  description:
    "EdWorld Co. is a student-focused education, networking, career readiness and opportunities platform for learners from 9th grade to B.Tech/M.Tech, researchers, and professionals.",
  keywords: [
    "EdWorld Co",
    "EdWorld",
    "Career Readiness",
    "ATS Resume Maker",
    "Interactive Mock Interviews",
    "Student Network",
    "Job Board",
    "Skill Calibration",
    "Interview Practice",
    "Project Studio",
  ],
  authors: [{ name: "EdWorld Co. Team", url: "https://www.edworld.co.in" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "EdWorld Co",
    startupImage: "/splash.png",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    shortcut: "/icon.png",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.edworld.co.in",
    siteName: "EdWorld Co.",
    title: "EdWorld Co. — Career & Skills Platform",
    description:
      "Student-focused education, networking, ATS Resume Maker, and Adaptive Mock Interviews.",
    images: [
      {
        url: "/images/edworld-logo.png",
        width: 800,
        height: 800,
        alt: "EdWorld Co. Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "EdWorld Co. — Career & Skills Platform",
    description: "Adaptive mock interviews, ATS resume optimization, and curated opportunities for students.",
    images: ["/images/edworld-logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jetbrainsMono.variable} scroll-smooth font-sans`}>
      <body className="min-h-screen flex flex-col bg-background text-foreground antialiased">
        <AuthProvider>
          <ToastProvider>
            <AppShell>{children}</AppShell>
            <OfflineNotice />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
