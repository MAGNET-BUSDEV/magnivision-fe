import { CameraDetailPage } from "@/features/operational/CameraDetailPage";

export default async function OperationalCameraRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CameraDetailPage id={decodeURIComponent(id)} />;
}
