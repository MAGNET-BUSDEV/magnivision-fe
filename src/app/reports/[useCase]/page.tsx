import { GenericReportPage } from "@/usecases/_generic/GenericReportPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ useCase: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { useCase } = await params;
  const { date } = await searchParams;
  return <GenericReportPage useCaseId={decodeURIComponent(useCase)} date={date} />;
}
