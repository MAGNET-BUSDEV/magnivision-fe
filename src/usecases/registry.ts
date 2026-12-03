import { reportHref } from "./report-routes";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { CameraViewDto, UseCaseDto } from "@/api/generated/magniVisionAPI.schemas";
import type { CameraStatus } from "@/contract/web";
import { GenericCardSummary } from "./_generic/GenericCardSummary";
import { GenericCameraPanel } from "./_generic/GenericCameraPanel";

// 3-slot UI registry (spec 2026-11-25, §3.5 B): every use case gets the generic card summary, camera panel and
// report page; a use case folder may override any slot. Overrides load lazily so a site that does not run a use
// case never downloads its code. A use case without a folder runs on the generic slots from day one.

export type CardSummaryProps = {
  useCaseId: string;
  useCase?: UseCaseDto;
  live: Record<string, unknown> | null;
  enabled: boolean;
};

export type CameraPanelProps = {
  camera: CameraViewDto;
  useCaseId: string;
  useCase?: UseCaseDto;
  status: CameraStatus | null | undefined;
  live: Record<string, unknown> | null;
};

export type UseCaseUi = {
  CardSummary: ComponentType<CardSummaryProps>;
  CameraPanel: ComponentType<CameraPanelProps>;
  /** The cross-camera report page. Use cases with a custom page link to its route; others use the generic one. */
  reportHref: string;
};

type Override = Partial<Omit<UseCaseUi, "reportHref">> & { reportHref?: string };

const OVERRIDES: Record<string, Override> = {
  vehicle_gate: { reportHref: "/vehicles" },
  cashier_presence: { reportHref: "/cashier" },
  restaurant_counter: { reportHref: "/restaurant" },
  restaurant_table: {
    reportHref: "/restaurant",
    CameraPanel: dynamic(() => import("./restaurant_table/CameraPanel").then((m) => m.RestaurantTableCameraPanel)),
  },
  horse_riding: { reportHref: "/rides" },
};

export function getUseCaseUi(useCaseId: string): UseCaseUi {
  const o = OVERRIDES[useCaseId] ?? {};
  return {
    CardSummary: o.CardSummary ?? GenericCardSummary,
    CameraPanel: o.CameraPanel ?? GenericCameraPanel,
    reportHref: o.reportHref ?? reportHref(useCaseId),
  };
}
