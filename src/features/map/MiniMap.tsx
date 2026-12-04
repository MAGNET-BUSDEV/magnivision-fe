"use client";

import Link from "next/link";
import type { CameraViewDto } from "@/api/generated/magniVisionAPI.schemas";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { imagePinsFor, useSiteMap } from "./site-map";

// Where one camera sits on the site plan, for the camera page. Links to the full map.
export function CameraOnMap({ camera, cameras }: { camera: CameraViewDto; cameras: CameraViewDto[] }) {
  const map = useSiteMap();
  const { me } = useMe();
  const canEdit = roleAtLeast(me?.role ?? "USER", "MANAGER");
  const pin = map.source === "google" ? null : imagePinsFor(map, cameras)[camera.id];
  const onGoogle = map.source === "google" && map.googlePins[camera.id];
  return (
    <div className="flex flex-col gap-2 border-t border-ink/[0.08] pt-3">
      <h3 className="text-sm font-extrabold text-ink">On the map</h3>
      {pin ? (
        <Link
          href={`/operational?view=map&cam=${encodeURIComponent(camera.id)}`}
          aria-label={`Show ${camera.name} on the map`}
          className="relative block h-32 overflow-hidden rounded-[14px] border border-ink/[0.08] bg-[#EEF0F5]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- the site plan */}
          <img
            src={map.image.url}
            alt=""
            className="absolute max-w-none"
            style={{ width: "300%", left: "50%", top: "50%", transform: `translate(-${pin.x}%, -${pin.y}%)` }}
          />
          <span className="absolute top-1/2 left-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-good shadow-[0_0_0_4px_#fff]" />
        </Link>
      ) : (
        <p className="text-[13px] text-muted">{onGoogle ? "Placed on Google Maps." : "Not placed on the map yet."}</p>
      )}
      <span className="flex gap-3 text-[13px] font-extrabold">
        {(pin || onGoogle) && (
          <Link href={`/operational?view=map&cam=${encodeURIComponent(camera.id)}`} className="text-accent hover:underline">
            Show on map
          </Link>
        )}
        {canEdit && (
          <Link href="/operational/site-map" className="text-accent hover:underline">
            {pin || onGoogle ? "Move on map" : "Place on map"}
          </Link>
        )}
      </span>
    </div>
  );
}
