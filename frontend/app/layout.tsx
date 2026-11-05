import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import WaveCanvas from "@/components/WaveCanvas";
import ClickRipple from "@/components/ClickRipple";
import PageTransition from "@/components/PageTransition";
import { AuthProvider } from "@/components/AuthProvider";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Oboros — anonymisation de documents",
  description: "Anonymisez vos documents en local, puis réinjectez les données réelles.",
};
export const viewport: Viewport = { themeColor: "#07090E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${grotesk.variable} ${mono.variable}`}>
      <body>
        <WaveCanvas position="top" />
        <WaveCanvas position="bottom" />
        <ClickRipple />
        <PageTransition />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
