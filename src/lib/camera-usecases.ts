import type { CameraUseCaseViewDto, CameraViewDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus, CameraUseCaseStatus } from "@/contract/web";

// Contract v0.7+: a camera runs zero or more use cases (`camera.useCases[]`), and its engine status reports per use
// case (`status.useCases[id]`). These helpers keep the pages free of that bookkeeping.

/** Use cases attached to the camera; `enabledOnly` drops the ones switched off. Sorted by id, as the API sends them. */
export function cameraUseCases(cam: Pick<CameraViewDto, "useCases">, enabledOnly = false): CameraUseCaseViewDto[] {
  const list = cam.useCases ?? [];
  return enabledOnly ? list.filter((u) => u.enabled) : list;
}

/** Ids of the enabled use cases. */
export const enabledUseCaseIds = (cam: Pick<CameraViewDto, "useCases">) => cameraUseCases(cam, true).map((u) => u.useCase);

/** Whether the camera runs (enabled) any of the given use cases. */
export const runsAnyOf = (cam: Pick<CameraViewDto, "useCases">, ids: string[]) =>
  cameraUseCases(cam, true).some((u) => ids.includes(u.useCase));

/** The first enabled use case, else the first attached one: the default tab and zone editor target. */
export function primaryUseCase(cam: Pick<CameraViewDto, "useCases">): string | null {
  return cameraUseCases(cam, true)[0]?.useCase ?? cameraUseCases(cam)[0]?.useCase ?? null;
}

/** One use case's slot in the engine status, or null. */
export function readUseCaseStatus(status: CameraStatus | null | undefined, useCase: string): CameraUseCaseStatus | null {
  return status?.useCases?.[useCase] ?? null;
}

/** The live values the engine reports for one use case (empty when not reporting). */
export function readUseCaseLive<T = Record<string, unknown>>(status: CameraStatus | null | undefined, useCase: string): T | null {
  const live = readUseCaseStatus(status, useCase)?.live;
  return (live ?? null) as T | null;
}

/** Every config the engine refused, as `[useCase, reason]`. */
export function configErrors(status: CameraStatus | null | undefined): [string, string][] {
  return Object.entries(status?.useCases ?? {})
    .filter(([, s]) => Boolean(s?.configError))
    .map(([uc, s]) => [uc, s.configError as string]);
}

/** First refusal reason (for a short label), or null. */
export const firstConfigError = (status: CameraStatus | null | undefined) => configErrors(status)[0]?.[1] ?? null;

export type ConfigState = "saved" | "applied" | "waiting" | "rejected" | "none";

/** Saved → Applied state of one use case's config: applied when the engine runs the active version. */
export function ucConfigState(
  uc: Pick<CameraUseCaseViewDto, "useCase" | "activeVersion">,
  status: CameraStatus | null | undefined,
): ConfigState {
  const s = readUseCaseStatus(status, uc.useCase);
  if (!s || s.appliedVersion == null) return "saved";
  if (s.configError) return "rejected";
  return s.appliedVersion === uc.activeVersion ? "applied" : "waiting";
}

/** The camera's overall config state: rejected beats waiting beats saved beats applied. */
export function cameraConfigState(cam: Pick<CameraViewDto, "useCases">, status: CameraStatus | null | undefined): ConfigState {
  const ucs = cameraUseCases(cam, true);
  if (ucs.length === 0) return "none";
  const states = ucs.map((u) => ucConfigState(u, status));
  for (const s of ["rejected", "waiting", "saved"] as const) if (states.includes(s)) return s;
  return "applied";
}

/** Highest active version over the enabled use cases (a compact "vN" label). */
export const maxActiveVersion = (cam: Pick<CameraViewDto, "useCases">) =>
  cameraUseCases(cam, true).reduce<number | null>((m, u) => (m == null || u.activeVersion > m ? u.activeVersion : m), null);
