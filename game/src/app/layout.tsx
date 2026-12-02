import { ClerkProvider } from "@clerk/nextjs";
import { Archivo } from "next/font/google";

import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";

import { TRPCReactProvider } from "@/utils/trpc-provider";

import "@/styles/globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Earth Doom",
  description: "Earth Doom - www.earthdoom.com",
  authors: [{ name: "Daniel" }],
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
    other: [{ rel: "mask-icon", url: "/safari-pinned-tab.svg", color: "#4cc3f2" }],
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

/** Root layout: html shell, font, auth + data providers. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider>
          <TRPCReactProvider>
            <div className={`${archivo.variable} font-sans`}>{children}</div>
          </TRPCReactProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
