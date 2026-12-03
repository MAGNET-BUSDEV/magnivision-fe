import { ZoneEditorPage } from "@/features/cameras/ZoneEditorPage";

export default async function CameraZonesRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ useCase?: string | string[] }>;
}) {
  const { id } = await params;
  const { useCase } = await searchParams;
  return <ZoneEditorPage id={id} useCase={typeof useCase === "string" ? useCase : undefined} />;
}
