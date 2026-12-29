import type { Metadata } from "next";

// The page is a client component, which can't export metadata itself
export const metadata: Metadata = { title: "Create player" };

export { default } from "@/components/common/Layout/TitleLayout";
