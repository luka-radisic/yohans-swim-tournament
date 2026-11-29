import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Press_Start_2P } from "next/font/google";
import "./globals.css";

const pixelFont = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
});

const arcadeSans = Chakra_Petch({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-arcade",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yohan's Swim Tournament — 16-Bit Pixel World Tour",
  description:
    "Swim across 8 world-famous Olympic pools as Yohan Daclan (12.5 Swim Club) with Mom Tessa cheering poolside! Built for iPad, Galaxy Z Fold 7, mobile, and desktop.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Yohan Swim",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${pixelFont.variable} ${arcadeSans.variable}`}
    >
      <body className="bg-slate-950 text-white antialiased selection:bg-amber-400 selection:text-slate-950 overflow-hidden">
        {children}
      </body>
    </html>
  );
}
