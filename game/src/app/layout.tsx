import { ClerkProvider } from "@clerk/nextjs";
import { Archivo } from "next/font/google";

import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";

import { TRPCReactProvider } from "@/utils/trpc-provider";
import { clerkAppearance } from "@/utils/clerk-appearance";

import "@/styles/globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Earth Doom", template: "%s · Earth Doom" },
  description: "Earth Doom - www.earthdoom.com",
  authors: [{ name: "Daniel" }],
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon-32x32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png?v=2", sizes: "16x16", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
    other: [
      { rel: "mask-icon", url: "/safari-pinned-tab.svg", color: "#4cc3f2" },
    ],
  },
  openGraph: {
    title: "Earth Doom - www.earthdoom.com",
    description: "Earth Doom - www.earthdoom.com",
    url: "https://www.earthdoom.com",
    siteName: "earthdoom.com",
    locale: "en_US",
  },
  other: { "msapplication-TileColor": "#0a0f16" },
};

export const viewport: Viewport = {
  themeColor: "#0a0f16",
};

/**
 * Root layout: html shell, font, auth + data providers. The font variable sits on
 * <html> so Clerk popovers (portalled to <body>) get Archivo too.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <ClerkProvider appearance={clerkAppearance}>
          <TRPCReactProvider>
            <div className="font-sans">{children}</div>
          </TRPCReactProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
