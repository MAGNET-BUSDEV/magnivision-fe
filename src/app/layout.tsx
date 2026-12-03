import type { Metadata } from "next";
import { Geist_Mono, Nunito } from "next/font/google";
import { CommandCenterShell } from "@/components/CommandCenterShell";
import { Providers } from "@/app/providers";
import { AuthProvider } from "@/auth/AuthProvider";
import { SiteZoneGate } from "@/lib/SiteZoneGate";
import { LiveProvider } from "@/live/LiveProvider";
import { AuditNoticeToaster } from "@/features/system-log/AuditNoticeToaster";
import "./globals.css";

// Nunito for UI text (Magnivision brand); Geist Mono for IDs, times and figures.
const nunito = Nunito({
  variable: "--font-nunito",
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
    <html lang="en" data-scroll-behavior="smooth" data-theme="light" className={`${nunito.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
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
