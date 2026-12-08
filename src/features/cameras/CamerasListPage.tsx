"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, Sliders, Edit3, AlertTriangle, Search } from "lucide-react";
import { useCamerasList, useCamerasRemove } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { useStatus } from "@/live";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { RequireRole } from "@/auth/RequireRole";
import { BTN_PRIMARY, PageHeader, Segmented } from "@/components/ui";
import { ApiError } from "@/api/http";
import { useQueryClient } from "@tanstack/react-query";
import { cameraConfigState, cameraUseCases, configErrors, firstConfigError, maxActiveVersion } from "@/lib/camera-usecases";
import { SetupTabs } from "@/components/client";

export function CamerasListPage() {
  const { me } = useMe();
  const isSuperadmin = roleAtLeast(me?.role ?? "USER", "SUPERADMIN");
  const queryClient = useQueryClient();

  const camerasQuery = useCamerasList();
  const usecasesQuery = useUsecasesList();
  const { cameras: liveStatus } = useStatus();

  const [search, setSearch] = useState("");
  const [selectedArea, setSelectedArea] = useState<string>("ALL");
  const [selectedUsecase, setSelectedUsecase] = useState<string>("ALL");

  const [deletingCamera, setDeletingCamera] = useState<{ id: string; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const removeMutation = useCamerasRemove({
    mutation: {
      onSuccess: () => {
        setDeletingCamera(null);
        setDeleteError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/cameras`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.code === "CAMERA_HAS_DATA") {
            setDeleteError("This camera has analytics data, so it can't be deleted. Deactivate it from Settings instead.");
          } else {
            setDeleteError(err.message || "Could not delete the camera.");
          }
        } else {
          setDeleteError("Something went wrong while deleting the camera.");
        }
      },
    },
  });

  const usecasesMap = new Map((usecasesQuery.data ?? []).map((u) => [u.id, u.label]));

  const cameras = camerasQuery.data ?? [];
  const areas = Array.from(new Set(cameras.map((c) => c.area).filter(Boolean))) as string[];

  // Status of one camera from the live stream (null = not reporting).
  type St = "on" | "lag" | "off" | "rej" | "dis";
  const stOf = (cam: (typeof cameras)[number]): St => {
    if (!cam.enabled) return "dis";
    const s = liveStatus[cam.id];
    if (!s) return "off";
    if (firstConfigError(s)) return "rej";
    return s.state === "RUNNING" ? "on" : "lag";
  };
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | St>("ALL");

  const filteredCameras = cameras.filter((cam) => {
    const q = search.toLowerCase();
    const matchSearch =
      cam.name.toLowerCase().includes(q) ||
      cam.id.toLowerCase().includes(q) ||
      (cam.area ?? "").toLowerCase().includes(q);
    const matchArea = selectedArea === "ALL" || cam.area === selectedArea;
    const matchUsecase = selectedUsecase === "ALL" || cameraUseCases(cam).some((u) => u.useCase === selectedUsecase);
    const matchStatus = selectedStatus === "ALL" || stOf(cam) === selectedStatus;
    return matchSearch && matchArea && matchUsecase && matchStatus;
  });

  const groups = Array.from(new Set(filteredCameras.map((c) => c.area || "Other"))).map((area) => ({
    area,
    cams: filteredCameras.filter((c) => (c.area || "Other") === area),
  }));

  const STATUS: Record<St, { t: string; dot: string; chip: string }> = {
    on: { t: "Online", dot: "bg-good", chip: "bg-good-bg text-good-ink" },
    lag: { t: "Paused", dot: "bg-warn", chip: "bg-warn-bg text-gold-ink" },
    off: { t: "Offline", dot: "bg-off", chip: "bg-off-bg text-ink-2" },
    rej: { t: "Config rejected", dot: "bg-crit", chip: "bg-crit-bg text-crit-ink" },
    dis: { t: "Inactive", dot: "bg-[#e1e3ee]", chip: "bg-surface-2 text-muted" },
  };
  const chips: { id: "ALL" | St; t: string; dot: string }[] = [
    { id: "ALL", t: "All", dot: "bg-ink" },
    ...(Object.keys(STATUS) as St[]).map((k) => ({ id: k, t: STATUS[k].t, dot: STATUS[k].dot })),
  ];
  const active = cameras.filter((c) => c.enabled).length;
  const selectCls =
    "h-[42px] cursor-pointer rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 text-[13px] font-extrabold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

  return (
    <RequireRole min="MANAGER">
      <SetupTabs />
      <PageHeader
        title="Cameras"
        subtitle={
          camerasQuery.isLoading
            ? "Loading cameras…"
            : `${cameras.length} registered · ${active} active. Click a camera to set its zones, versions and settings.`
        }
      >
        {isSuperadmin ? (
          <Link
            href="/config/cameras/new"
            className={BTN_PRIMARY}
          >
            <Plus className="size-[18px]" />
            Set up camera
          </Link>
        ) : (
          <span className="inline-flex min-h-[38px] items-center rounded-[10px] bg-surface-2 px-3 text-xs font-semibold text-ink-2">
            Adding or removing cameras: superadmin
          </span>
        )}
      </PageHeader>

      {/* Status and area filters, search */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented
          label="Filter status"
          value={selectedStatus}
          onChange={(v) => setSelectedStatus(v as typeof selectedStatus)}
          options={chips.map((c) => ({
            value: c.id,
            label: `${c.t} ${c.id === "ALL" ? cameras.length : cameras.filter((x) => stOf(x) === c.id).length}`,
          }))}
        />
        <Segmented
          label="Filter by area"
          value={selectedArea}
          onChange={setSelectedArea}
          options={[{ value: "ALL", label: "All areas" }, ...areas.map((a) => ({ value: a, label: a }))]}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select value={selectedUsecase} onChange={(e) => setSelectedUsecase(e.target.value)} aria-label="Filter by use case" className={selectCls}>
            <option value="ALL">All use cases</option>
            {(usecasesQuery.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="flex h-[42px] items-center gap-2 rounded-xl border border-ink/[0.06] bg-white/[0.65] px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
            <Search aria-hidden className="size-4 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search cameras"
              placeholder="Search name or ID"
              className="w-40 bg-transparent text-[13px] font-medium text-ink outline-none placeholder:text-muted"
            />
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-3xl p-2 sm:p-3 border border-white/80 bg-white/[0.66] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_rgba(27,26,46,0.06)]">
        <div className="md:overflow-x-auto">
          {/* Phones: each row becomes a card (CSS only, same markup) */}
          <table className="w-full text-left text-sm max-md:block md:min-w-[820px]">
            <thead className="max-md:hidden">
              <tr className="text-[13px] font-bold text-muted">
                <th className="px-4 py-2.5">Camera</th>
                <th className="px-4 py-2.5">Use case</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Configuration</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {groups.map((g) => (
                <Fragment key={g.area}>
                  <tr className="max-md:block">
                    <td colSpan={5} className="border-t border-ink/[0.08] max-md:block px-4 pt-4 pb-1.5 text-xs font-extrabold text-muted">
                      {g.area} · {g.cams.length} cameras
                    </td>
                  </tr>
                  {g.cams.map((cam) => {
                    const status = liveStatus[cam.id];
                    const st = stOf(cam);
                    const ver = maxActiveVersion(cam);
                    const state = cameraConfigState(cam, status);
                    const errs = configErrors(status);
                    const cfg =
                      state === "none"
                        ? { t: "No use case", cls: "bg-surface-2 text-muted" }
                        : state === "rejected"
                          ? { t: `Rejected · v${ver}`, cls: "bg-crit-bg text-crit-ink" }
                          : state === "applied"
                            ? { t: `Applied · v${ver}`, cls: "bg-good-bg text-good-ink" }
                            : state === "waiting"
                              ? { t: `Waiting for engine · v${ver}`, cls: "bg-info-bg text-info" }
                              : { t: `Saved · v${ver}`, cls: "bg-surface-2 text-muted" };
                    const ucText = cameraUseCases(cam).map((u) => usecasesMap.get(u.useCase) ?? u.useCase).join(", ") || "—";
                    return (
                      <tr key={cam.id} className={`border-t border-ink/[0.08] transition-colors hover:bg-accent/[0.06] max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:py-3 ${cam.enabled ? "" : "opacity-65"}`}>
                        <td className="px-4 py-3 max-md:col-span-2 max-md:py-0">
                          <Link href={`/operational/${encodeURIComponent(cam.id)}`} className="flex flex-col hover:underline">
                            <span className="flex items-center gap-2">
                              <span className="font-extrabold text-ink">{cam.name}</span>
                              {cam.auditCamera && (
                                <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[10px] font-extrabold text-gold-ink">Audit camera</span>
                              )}
                            </span>
                            <span className="font-mono text-xs text-muted">{cam.id}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-ink-2 max-md:col-span-2 max-md:py-0 max-md:text-[13px]">{ucText}</td>
                        <td className="px-4 py-3 max-md:py-0">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${STATUS[st].chip}`}>
                            <span aria-hidden className={`size-[7px] rounded-full ${STATUS[st].dot}`} />
                            {STATUS[st].t}
                            {status && typeof status.fps === "number" ? ` · ${status.fps.toFixed(1)} fps` : ""}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-md:py-0">
                          <span title={errs.map(([u, e]) => `${u}: ${e}`).join("\n") || undefined} className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold ${cfg.cls}`}>
                            {cfg.t}
                          </span>
                          {errs.length > 0 && <p className="mt-1 max-w-[280px] truncate text-xs text-crit">{errs.map(([u, e]) => `${u}: ${e}`).join(" · ")}</p>}
                        </td>
                        <td className="px-4 py-3 max-md:col-span-2 max-md:py-0">
                          <div className="flex items-center justify-end gap-1.5 max-md:justify-start">
                            <Link
                              href={`/config/cameras/${cam.id}/zones`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-accent px-3 text-xs font-extrabold text-white hover:bg-accent-hover"
                            >
                              <Sliders aria-hidden className="size-3.5" /> Zones
                            </Link>
                            <Link
                              href={`/config/cameras/${cam.id}`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-ink/10 bg-white/70 px-3 text-xs font-extrabold text-ink hover:bg-white"
                            >
                              <Edit3 aria-hidden className="size-3.5" /> Settings
                            </Link>
                            {isSuperadmin && (
                              <button
                                type="button"
                                title="Delete camera"
                                aria-label={`Delete ${cam.name}`}
                                onClick={() => {
                                  setDeletingCamera({ id: cam.id, name: cam.name });
                                  setDeleteError(null);
                                }}
                                className="grid size-9 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-crit-bg hover:text-crit"
                              >
                                <Trash2 aria-hidden className="size-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {groups.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-muted">
            {camerasQuery.isLoading ? "Loading cameras…" : "No cameras match the filters."}
          </p>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      {deletingCamera && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center gap-3 text-crit">
              <div className="grid size-10 place-items-center rounded-2xl bg-crit-bg">
                <AlertTriangle className="size-5 text-crit" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-ink">Delete camera?</h3>
                <p className="text-xs font-semibold text-muted">ID: {deletingCamera.id}</p>
              </div>
            </div>

            <p className="mt-4 text-xs font-semibold text-ink-2 leading-relaxed">
              Delete <strong className="text-ink">{deletingCamera.name}</strong>? This cannot be undone.
            </p>

            {deleteError && (
              <div role="alert" className="mt-3 rounded-2xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingCamera(null)}
                className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate({ id: deletingCamera.id })}
                className="rounded-xl bg-crit px-4 py-2 text-xs font-extrabold text-white hover:bg-crit disabled:opacity-50"
              >
                {removeMutation.isPending ? "Deleting…" : "Delete camera"}
              </button>
            </div>
          </div>
        </div>
      )}
    </RequireRole>
  );
}
