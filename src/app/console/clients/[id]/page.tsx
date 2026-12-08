import { ConsoleClientDetailPage } from "@/features/console/ConsolePages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConsoleClientDetailPage id={decodeURIComponent(id)} />;
}
