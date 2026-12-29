import type { Metadata } from "next";

import MilitaryView from "./_components/MilitaryView";

export const metadata: Metadata = { title: "Military" };

type SearchParams = Promise<{
  target?: string | string[];
  action?: string | string[];
}>;

/** `?target=&action=attack|defend` (from the Ranking page) pre-fills the form. */
export default async function MilitaryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { target, action } = await searchParams;

  return (
    <MilitaryView
      initialTarget={typeof target === "string" ? target : ""}
      initialMode={action === "defend" ? "defend" : "attack"}
    />
  );
}
