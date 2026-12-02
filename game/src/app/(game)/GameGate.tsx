"use client";

import { RedirectToSignIn, SignedIn, SignedOut } from "@clerk/nextjs";
import { Toaster, type ToasterProps } from "react-hot-toast";

import type { ReactNode } from "react";

const TOAST_OPTIONS: ToasterProps["toastOptions"] = {
  className: "bg-raised! text-ink! border! border-line-strong! shadow-panel!",
  success: { iconTheme: { primary: "#5fd68f", secondary: "#05131d" } },
  error: { iconTheme: { primary: "#ef5f5f", secondary: "#05131d" } },
};

/** Every game page requires a signed-in user; signed-out visitors go to sign in. */
export default function GameGate({ children }: { children: ReactNode }) {
  return (
    <>
      <SignedIn>
        <Toaster position="top-center" toastOptions={TOAST_OPTIONS} />
        {children}
      </SignedIn>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  );
}
