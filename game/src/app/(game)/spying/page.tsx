import SpyingView from "./_components/SpyingView";

type SearchParams = Promise<{ target?: string | string[] }>;

/** `?target=` (from the Ranking page) pre-fills the infiltration target. */
export default async function SpyingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { target } = await searchParams;

  return (
    <SpyingView initialTarget={typeof target === "string" ? target : ""} />
  );
}
