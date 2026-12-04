"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { BTN_SECONDARY, Card } from "@/components/ui";
import { imagePinsFor, useSiteMap } from "./site-map";

// Site settings: which map the Areas page shows and how many cameras are on it.
export function SiteMapCard() {
  const map = useSiteMap();
  const cameras = useCamerasList().data ?? [];
  const pins = map.source === "google" ? map.googlePins : imagePinsFor(map, cameras);
  const placed = cameras.filter((c) => pins[c.id]).length;
  return (
    <Card title="Camera map" subtitle="The map on the Areas page">
      <div className="flex flex-wrap items-center gap-4">
        {map.source === "image" && (
          // eslint-disable-next-line @next/next/no-img-element -- preview of the site plan
          <img src={map.image.url} alt="" className="h-[76px] w-[120px] shrink-0 rounded-xl border border-ink/[0.08] object-cover" />
        )}
        <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
          <span className="text-[14.5px] font-extrabold text-ink">{map.source === "google" ? "Google Maps" : `Site plan · ${map.image.name}`}</span>
          <span className="text-[12.5px] text-muted">
            {placed} of {cameras.length} cameras placed{map.updatedAt ? "" : " (estimated by area)"}. Kept in this browser until the server supports maps.
          </span>
        </span>
        <Link href="/operational/site-map" className={BTN_SECONDARY}>
          <Pencil aria-hidden className="size-4" /> Edit map
        </Link>
      </div>
    </Card>
  );
}
