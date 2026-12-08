"use client";

import { MAX_USE_CASES_PER_CAMERA, useCaseLimit } from "@/lib/limits";
import { SiteMapCard } from "@/features/map/SiteMapCard";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Save } from "lucide-react";
import { useSiteSettingsGet, useSiteSettingsUpdate } from "@/api/generated/site-settings/site-settings";
import type { SiteSettingsDto, UpdateSiteSettingsDto } from "@/api/generated/magniVisionAPI.schemas";
import { ApiError } from "@/api/http";
import { useMe } from "@/auth/AuthProvider";
import { RequireRole } from "@/auth/RequireRole";
import { roleAtLeast } from "@/auth/roles";
import { Badge, Card, Note, PageHeader } from "@/components/ui";
import { setSiteTimeZone } from "@/lib/time";
import { SettingsTabs } from "@/components/client";

const INPUT =
  "mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";
const LABEL = "block text-[13px] font-extrabold text-ink";

type DayKey = "recordingRetentionDays" | "snapshotRetentionDays" | "auditSnapshotRetentionDays" | "evidenceRetentionDays";

const RETENTION: { key: DayKey; label: string; hint?: string }[] = [
  { key: "recordingRetentionDays", label: "Recording retention (days)", hint: "For cameras without their own setting" },
  { key: "snapshotRetentionDays", label: "Snapshot retention (days)" },
  { key: "auditSnapshotRetentionDays", label: "Audit camera snapshot retention (days)" },
  { key: "evidenceRetentionDays", label: "Evidence retention (days)", hint: "For cameras without their own evidence setting" },
];

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-[11px] font-bold text-crit-ink">{error}</p>}
      {hint && <Note>{hint}</Note>}
    </div>
  );
}

function SiteSettingsForm({ settings, canEdit }: { settings: SiteSettingsDto; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [siteName, setSiteName] = useState(settings.siteName);
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [brandSubtitle, setBrandSubtitle] = useState(settings.brandSubtitle ?? "");
  const [brandLogoUrl, setBrandLogoUrl] = useState(settings.brandLogoUrl ?? "");
  // The frontend caps it at 4 (see lib/limits); a higher server value shows, and saves, as 4.
  const [maxUseCases, setMaxUseCases] = useState(String(useCaseLimit(settings.maxUseCasesPerCamera)));
  const [days, setDays] = useState<Record<DayKey, string>>({
    recordingRetentionDays: String(settings.recordingRetentionDays),
    snapshotRetentionDays: String(settings.snapshotRetentionDays),
    auditSnapshotRetentionDays: String(settings.auditSnapshotRetentionDays),
    evidenceRetentionDays: String(settings.evidenceRetentionDays),
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const update = useSiteSettingsUpdate({
    mutation: {
      onSuccess: (result) => {
        if (result.timeZone !== settings.timeZone) setSiteTimeZone(result.timeZone);
        void queryClient.invalidateQueries();
        setFieldErrors({});
        setGeneralError(null);
        setSaved(true);
      },
      onError: (err) => {
        setSaved(false);
        if (err instanceof ApiError) {
          const errs: Record<string, string> = {};
          for (const item of err.errors ?? []) errs[item.path.replace(/^\//, "")] = item.message;
          setFieldErrors(errs);
          setGeneralError(err.message || "Could not save the site settings.");
        } else {
          setGeneralError("Something went wrong while saving.");
        }
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError(null);
    setSaved(false);

    const data: UpdateSiteSettingsDto = {};
    if (siteName.trim() !== settings.siteName) data.siteName = siteName.trim();
    if (timeZone.trim() !== settings.timeZone) data.timeZone = timeZone.trim();
    // Branding: an empty field clears the value (null).
    const sub = brandSubtitle.trim() || null;
    if (sub !== (settings.brandSubtitle ?? null)) data.brandSubtitle = sub;
    const logo = brandLogoUrl.trim() || null;
    if (logo !== (settings.brandLogoUrl ?? null)) data.brandLogoUrl = logo;
    if (Number(maxUseCases) !== settings.maxUseCasesPerCamera) data.maxUseCasesPerCamera = Number(maxUseCases);
    for (const { key } of RETENTION) {
      if (Number(days[key]) !== settings[key]) data[key] = Number(days[key]);
    }
    if (Object.keys(data).length === 0) {
      setSaved(true);
      return;
    }
    update.mutate({ data });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {generalError && (
        <div role="alert" className="rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-crit" />
            <span>{generalError}</span>
          </div>
        </div>
      )}

      <Card title="Identity and time zone" subtitle="Site name and the time zone used for every time and report">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="site-name" label="Site name" error={fieldErrors["siteName"]}>
            <input
              id="site-name"
              type="text"
              maxLength={100}
              disabled={!canEdit}
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className={INPUT}
            />
          </Field>
          <Field id="site-zone" label="Time zone" error={fieldErrors["timeZone"]} hint="IANA zone name, for example Asia/Jakarta or Asia/Makassar">
            <input
              id="site-zone"
              type="text"
              list="site-zones"
              disabled={!canEdit}
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              className={INPUT}
            />
            <datalist id="site-zones">
              {Intl.supportedValuesOf("timeZone").map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </Field>
        </div>
      </Card>

      <Card title="Branding" subtitle="Shown on the sign-in page and at the top of the menu">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="site-subtitle" label="Subtitle" error={fieldErrors["brandSubtitle"]} hint="Optional, for example the site's city. Leave empty to hide it.">
            <input
              id="site-subtitle"
              type="text"
              maxLength={160}
              disabled={!canEdit}
              value={brandSubtitle}
              onChange={(e) => setBrandSubtitle(e.target.value)}
              className={INPUT}
            />
          </Field>
          <Field id="site-logo" label="Logo URL" error={fieldErrors["brandLogoUrl"]} hint="A path such as /logo.png or an https:// address. Leave empty to use the Magnivision logo.">
            <input
              id="site-logo"
              type="text"
              inputMode="url"
              maxLength={500}
              pattern="(/[^/].*|https?://.+)"
              title="A path starting with / or an http(s) URL"
              disabled={!canEdit}
              value={brandLogoUrl}
              onChange={(e) => setBrandLogoUrl(e.target.value)}
              className={INPUT}
            />
          </Field>
        </div>
      </Card>

      <Card title="Cameras" subtitle="Limits for the AI use cases running on each camera">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="site-max-uc"
            label="Active use cases per camera"
            error={fieldErrors["maxUseCasesPerCamera"]}
            hint={`1 to ${MAX_USE_CASES_PER_CAMERA}. ${MAX_USE_CASES_PER_CAMERA} is the most a camera can run in real time.`}
          >
            <input
              id="site-max-uc"
              type="number"
              min={1}
              max={MAX_USE_CASES_PER_CAMERA}
              required
              disabled={!canEdit}
              value={maxUseCases}
              onChange={(e) => setMaxUseCases(e.target.value)}
              className={INPUT}
            />
          </Field>
        </div>
      </Card>

      <SiteMapCard />

      <Card title="Data retention" subtitle="How long data is kept before it is cleaned up">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {RETENTION.map(({ key, label, hint }) => (
            <Field key={key} id={`site-${key}`} label={label} error={fieldErrors[key]} hint={hint}>
              <input
                id={`site-${key}`}
                type="number"
                min={1}
                max={3650}
                disabled={!canEdit}
                value={days[key]}
                onChange={(e) => setDays({ ...days, [key]: e.target.value })}
                className={INPUT}
              />
            </Field>
          ))}
        </div>
      </Card>

      {canEdit ? (
        <div className="flex items-center justify-end gap-3 pt-2">
          {saved && <Badge tone="good">Saved</Badge>}
          <button
            type="submit"
            disabled={update.isPending}
            className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="size-4" />
            {update.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      ) : (
        <Note>Only a superadmin can change site settings.</Note>
      )}
    </form>
  );
}

export function SiteSettingsPage() {
  const { me } = useMe();
  const canEdit = roleAtLeast(me?.role ?? "USER", "SUPERADMIN");
  const settingsQuery = useSiteSettingsGet();
  const settings = settingsQuery.data;

  return (
    <RequireRole min="MANAGER">
      <SettingsTabs />
      <PageHeader title="Site settings" subtitle="Branding, time zone, camera limits and data retention for the whole site." />
      {!settings ? (
        <Card>
          <div className="py-12 text-center text-xs font-bold text-muted">
            {settingsQuery.isError ? "Could not load the site settings." : "Loading site settings…"}
          </div>
        </Card>
      ) : (
        <SiteSettingsForm settings={settings} canEdit={canEdit} />
      )}
    </RequireRole>
  );
}
