import { OperationalPage } from "@/features/operational/OperationalPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string | string[]; cam?: string | string[] }> }) {
  const { view, cam } = await searchParams;
  return <OperationalPage view={view === "map" ? "map" : "grid"} cam={typeof cam === "string" ? cam : undefined} />;
}
