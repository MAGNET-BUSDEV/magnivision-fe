// The frontend caps the AI use cases per camera at 4 so the engine keeps up in real time. The backend allows up to 16
// (site setting `maxUseCasesPerCamera`); the effective limit is the lower of the two.
export const MAX_USE_CASES_PER_CAMERA = 4;

export function useCaseLimit(siteSetting: number | null | undefined): number {
  const v = typeof siteSetting === "number" && Number.isFinite(siteSetting) ? Math.round(siteSetting) : MAX_USE_CASES_PER_CAMERA;
  return Math.min(Math.max(v, 1), MAX_USE_CASES_PER_CAMERA);
}
