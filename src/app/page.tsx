import { ActivityOverview } from "@/usecases/overview/ActivityOverview";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return <ActivityOverview date={date} />;
}
