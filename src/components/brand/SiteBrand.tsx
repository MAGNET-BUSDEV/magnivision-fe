"use client";

import { useState } from "react";
import { useSiteSettingsBranding } from "@/api/generated/site-settings/site-settings";
import { MagnivisionMark, MagnivisionWordmark } from "./MagnivisionMark";

// Login and sidebar branding from `GET /api/v1/site-settings/branding` (public, contract v0.8). The site's own logo
// replaces the Magnivision mark when set; the site name and subtitle sit beside it. While loading, or if the request
// fails, the Magnivision mark and wordmark show instead.
export function useBranding() {
  const q = useSiteSettingsBranding({ query: { staleTime: 5 * 60_000, retry: 1 } });
  return q.data ?? null;
}

const safeLogo = (url: string | null | undefined) => (url && (/^\/(?!\/)/.test(url) || /^https?:\/\//i.test(url)) ? url : null);

export function SiteLogo({ size, className = "" }: { size: number; className?: string }) {
  const brand = useBranding();
  const [broken, setBroken] = useState<string | null>(null);
  const logo = safeLogo(brand?.brandLogoUrl);
  if (!logo || broken === logo) return <MagnivisionMark size={size} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logo}
      alt={brand?.siteName ?? "Site logo"}
      width={size}
      height={size}
      onError={() => setBroken(logo)}
      className={`shrink-0 rounded-[12px] bg-white object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function SiteName({ className = "", subtitleClassName = "" }: { className?: string; subtitleClassName?: string }) {
  const brand = useBranding();
  if (!brand?.siteName) return <MagnivisionWordmark className={className} />;
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={`truncate font-extrabold tracking-[-0.02em] text-ink ${className}`}>{brand.siteName}</span>
      {brand.brandSubtitle && <span className={`truncate text-xs font-semibold text-muted ${subtitleClassName}`}>{brand.brandSubtitle}</span>}
    </span>
  );
}
