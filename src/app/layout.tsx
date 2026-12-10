import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { CommandCenterShell } from "@/components/CommandCenterShell";
import { Providers } from "@/app/providers";
import { AuthProvider } from "@/auth/AuthProvider";
import { SiteZoneGate } from "@/lib/SiteZoneGate";
import { LiveProvider } from "@/live/LiveProvider";
import { AuditNoticeToaster } from "@/features/system-log/AuditNoticeToaster";
import { THEME_BOOT } from "@/lib/theme";
import "./globals.css";

// Plus Jakarta Sans for UI text; Geist Mono for IDs, times and figures.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Magnivision",
  description: "AI camera monitoring by Magnet",
  icons: {
    icon: "/magnivision.svg",
    shortcut: "/magnivision.svg",
    apple: "/magnivision.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" data-theme="light" className={`${jakarta.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-full bg-bg font-sans text-ink selection:bg-violet-200 selection:text-ink">
        <Providers>
          <AuthProvider>
            <SiteZoneGate>
              <LiveProvider>
                <CommandCenterShell>
                  {children}
                </CommandCenterShell>
                <AuditNoticeToaster />
              </LiveProvider>
            </SiteZoneGate>
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
