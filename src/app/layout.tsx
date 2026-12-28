import type { Metadata } from "next";
import { Cinzel_Decorative, Crimson_Pro, IM_Fell_English, Geist } from "next/font/google";
import Feedback from '@/components/feedback/Feedback'
import AuthProvider from '@/components/AuthProvider'
import NavigationOrigin from './NavigationOrigin'
import "./globals.css";

// Ornate display font for titles (like Lovable)
const cinzelDecorative = Cinzel_Decorative({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "700", "900"],
});

// Clean serif for body text
const crimsonPro = Crimson_Pro({
  variable: "--font-crimson",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Manuscript/italic style for quotes and subtitles
const imFellEnglish = IM_Fell_English({
  variable: "--font-manuscript",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Átrias Wiki",
  description: "A wiki for the world of Átrias - an original D&D campaign setting",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body
        className={`${cinzelDecorative.variable} ${crimsonPro.variable} ${imFellEnglish.variable} ${geist.variable} antialiased bg-zinc-900`}
      >
        <AuthProvider>
          <NavigationOrigin>{children}</NavigationOrigin>
          <Feedback />
        </AuthProvider>
      </body>
    </html>
  );
}
