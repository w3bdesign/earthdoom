import Link from "next/link";

import type { ReactNode } from "react";

import BrandMark from "@/components/common/Brand/BrandMark";

/**
 * Shell for the sign-in and sign-up pages. Signed-out visitors see only the
 * brand (logo + wordmark) and the Clerk form: no game navigation, resource bar or mail badge.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center bg-ground px-4 text-ink">
      <header className="flex h-16 items-center">
        <Link
          href="/"
          className="flex items-center gap-3 text-sm font-bold tracking-[0.18em] uppercase font-stretch-125%"
        >
          <BrandMark />
          Earth Doom
        </Link>
      </header>
      <main
        id="main"
        className="flex w-full flex-1 items-start justify-center pt-6 md:items-center md:pt-0"
      >
        {children}
      </main>
    </div>
  );
}
