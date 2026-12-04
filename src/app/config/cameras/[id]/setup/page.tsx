import { CameraSetupPage } from "@/features/cameras/setup/CameraSetupPage";

export default async function CameraSetupRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string | string[]; useCase?: string | string[] }>;
}) {
  const { id } = await params;
  const { step, useCase } = await searchParams;
  return (
    <CameraSetupPage
      id={decodeURIComponent(id)}
      step={typeof step === "string" ? step : undefined}
      useCase={typeof useCase === "string" ? useCase : undefined}
    />
  );
}
