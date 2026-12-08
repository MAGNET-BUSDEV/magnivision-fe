"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, Copy, KeyRound, Pencil, Plus, Send, Trash2, Webhook } from "lucide-react";
import {
  useWebhooksCreate,
  useWebhooksDeliveries,
  useWebhooksList,
  useWebhooksRemove,
  useWebhooksRotateSecret,
  useWebhooksTest,
  useWebhooksUpdate,
} from "@/api/generated/integration/integration";
import { useCamerasList } from "@/api/generated/cameras/cameras";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import type {
  CreateWebhookDto,
  Severity,
  UseCaseDto,
  WebhookDeliveryStatus,
  WebhookEndpointDto,
  WebhookTestResultDto,
} from "@/api/generated/magniVisionAPI.schemas";
import { ApiError } from "@/api/http";
import { RequireRole } from "@/auth/RequireRole";
import { BTN_PRIMARY, BTN_SECONDARY, Badge, GLASS_SURFACE, PageHeader, Segmented, SeverityBadge } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { IntegrationTabs, SettingsTabs } from "@/components/client";
import { fmtLocalTime, localDate } from "@/lib/time";

const INPUT =
  "mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";
const LABEL = "block text-[13px] font-extrabold text-ink";
const SMALL_BTN =
  "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-ink/10 bg-white/70 px-3 text-[13px] font-extrabold text-ink-2 transition hover:bg-white hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";
const INTEGRATION_DOCS = "/api/integration-docs";
const PAGE_SIZE = 25;

const fmtDateTime = (iso: string) => `${localDate(iso)} ${fmtLocalTime(iso)}`;

function errMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message || fallback : fallback;
}

function fieldErrors(err: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (err instanceof ApiError) for (const e of err.errors ?? []) out[e.path.replace(/^\//, "").split("/")[0]] = e.message;
  return out;
}

// ── Chips: a multi-select where nothing selected means "all" ──
function ChipSelect({
  label,
  hint,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  hint: string;
  options: { value: string; label: string; group?: string }[];
  value: string[];
  onChange: (v: string[]) => void;
  error?: string;
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const groups = Array.from(new Set(options.map((o) => o.group ?? "")));
  return (
    <fieldset>
      <legend className={LABEL}>{label}</legend>
      <p className="mt-0.5 text-xs text-muted">{value.length === 0 ? `All · ${hint}` : `${value.length} selected · ${hint}`}</p>
      <div className="mt-2 flex max-h-44 flex-col gap-2 overflow-y-auto">
        {options.length === 0 && <span className="text-xs text-muted">Nothing to choose from yet.</span>}
        {groups.map((g) => (
          <div key={g || "all"} className="flex flex-wrap items-center gap-1.5">
            {g && <span className="w-full text-[11px] font-bold text-muted">{g}</span>}
            {options
              .filter((o) => (o.group ?? "") === g)
              .map((o) => {
                const on = value.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(o.value)}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-[13px] font-bold ${
                      on ? "bg-ink text-white" : "border border-ink/10 bg-white text-ink-2 hover:border-accent/40"
                    }`}
                  >
                    {on && <Check aria-hidden className="size-3.5" />}
                    {o.label}
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      {error && <p className="mt-1 text-[11px] font-bold text-crit-ink">{error}</p>}
    </fieldset>
  );
}

// ── Create / edit form ──
function WebhookForm({
  initial,
  catalog,
  onClose,
  onCreated,
}: {
  initial: WebhookEndpointDto | null;
  catalog: UseCaseDto[];
  onClose: () => void;
  onCreated: (name: string, secret: string) => void;
}) {
  const queryClient = useQueryClient();
  const camerasQuery = useCamerasList();
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [cameraIds, setCameraIds] = useState<string[]>(initial?.cameraIds ?? []);
  const [useCases, setUseCases] = useState<string[]>(initial?.useCases ?? []);
  const [eventTypes, setEventTypes] = useState<string[]>(initial?.eventTypes ?? []);
  const [minSeverity, setMinSeverity] = useState<Severity>(initial?.minSeverity ?? "info");
  const [timeoutMs, setTimeoutMs] = useState(String(initial?.timeoutMs ?? 5000));
  const [secret, setSecret] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);

  const done = () => void queryClient.invalidateQueries({ queryKey: ["/api/v1/webhooks"] });
  const onError = (err: unknown) => {
    setErrors(fieldErrors(err));
    setGeneral(errMessage(err, "Could not save the webhook."));
  };
  const create = useWebhooksCreate({
    mutation: {
      onSuccess: (res) => {
        done();
        onCreated(res.name, res.secret);
      },
      onError,
    },
  });
  const update = useWebhooksUpdate({
    mutation: {
      onSuccess: () => {
        done();
        onClose();
      },
      onError,
    },
  });
  const pending = create.isPending || update.isPending;

  // Event types are qualified `<useCase>.<type>`; offered for the chosen use cases (or all of them).
  const ucForEvents = catalog.filter((u) => useCases.length === 0 || useCases.includes(u.id));
  const eventOptions = ucForEvents.flatMap((u) => (u.events ?? []).map((e) => ({ value: `${u.id}.${e.type}`, label: e.type.replace(/_/g, " "), group: u.label })));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneral(null);
    const data: CreateWebhookDto = {
      name: name.trim(),
      url: url.trim(),
      enabled,
      cameraIds,
      useCases,
      // Drop event types whose use case is no longer selected.
      eventTypes: eventTypes.filter((t) => useCases.length === 0 || useCases.includes(t.split(".")[0])),
      minSeverity,
      timeoutMs: Number(timeoutMs),
    };
    if (initial) update.mutate({ id: initial.id, data });
    else create.mutate({ data: secret.trim() ? { ...data, secret: secret.trim() } : data });
  };

  return (
    <Modal
      wide
      title={initial ? `Edit ${initial.name}` : "New webhook"}
      subtitle="Events matching every filter below are sent as a signed POST to the URL."
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Cancel
          </button>
          <button type="submit" form="webhook-form" disabled={pending} className={BTN_PRIMARY}>
            {pending ? "Saving…" : initial ? "Save changes" : "Create webhook"}
          </button>
        </>
      }
    >
      <form id="webhook-form" onSubmit={submit} className="flex flex-col gap-4">
        {general && (
          <p role="alert" className="rounded-2xl bg-crit-bg px-3.5 py-2.5 text-sm font-semibold text-crit-ink">
            {general}
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wh-name" className={LABEL}>
              Name <span className="text-crit">*</span>
            </label>
            <input id="wh-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} placeholder="Ticketing system" />
            {errors.name && <p className="mt-1 text-[11px] font-bold text-crit-ink">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="wh-url" className={LABEL}>
              URL <span className="text-crit">*</span>
            </label>
            <input id="wh-url" required type="url" maxLength={2048} value={url} onChange={(e) => setUrl(e.target.value)} className={INPUT} placeholder="https://example.com/hooks/magnivision" />
            {errors.url && <p className="mt-1 text-[11px] font-bold text-crit-ink">{errors.url}</p>}
          </div>
        </div>

        <ChipSelect
          label="Cameras"
          hint="pick cameras to narrow it down"
          options={(camerasQuery.data ?? []).map((c) => ({ value: c.id, label: c.name, group: c.area ?? "No area" }))}
          value={cameraIds}
          onChange={setCameraIds}
          error={errors.cameraIds}
        />
        <ChipSelect
          label="Use cases"
          hint="pick use cases to narrow it down"
          options={catalog.map((u) => ({ value: u.id, label: u.label }))}
          value={useCases}
          onChange={setUseCases}
          error={errors.useCases}
        />
        <ChipSelect label="Event types" hint="pick events to narrow it down" options={eventOptions} value={eventTypes} onChange={setEventTypes} error={errors.eventTypes} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="wh-sev" className={LABEL}>
              Lowest severity
            </label>
            <select id="wh-sev" value={minSeverity} onChange={(e) => setMinSeverity(e.target.value as Severity)} className={INPUT}>
              <option value="info">Info and up</option>
              <option value="warning">Warning and up</option>
              <option value="critical">Critical only</option>
            </select>
          </div>
          <div>
            <label htmlFor="wh-timeout" className={LABEL}>
              Timeout (ms)
            </label>
            <input id="wh-timeout" type="number" min={1000} max={30000} step={500} required value={timeoutMs} onChange={(e) => setTimeoutMs(e.target.value)} className={INPUT} />
            {errors.timeoutMs && <p className="mt-1 text-[11px] font-bold text-crit-ink">{errors.timeoutMs}</p>}
          </div>
          <label className="flex items-center gap-2.5 self-end pb-3 text-sm font-bold text-ink">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-[#6e56cf]" />
            Sending on
          </label>
        </div>

        {!initial && (
          <div>
            <label htmlFor="wh-secret" className={LABEL}>
              Signing secret
            </label>
            <input
              id="wh-secret"
              type="password"
              autoComplete="new-password"
              minLength={16}
              maxLength={256}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className={INPUT}
              placeholder="Leave empty to generate one"
            />
            <p className="mt-1 text-xs text-muted">16 to 256 characters. Used for the X-Signature-256 header. It is shown once after saving.</p>
            {errors.secret && <p className="mt-1 text-[11px] font-bold text-crit-ink">{errors.secret}</p>}
          </div>
        )}
      </form>
    </Modal>
  );
}

// ── The secret, shown once ──
function SecretModal({ title, secret, onClose }: { title: string; secret: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Modal
      title={title}
      subtitle="Copy it now. It will not be shown again."
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={BTN_PRIMARY}>
          I have saved it
        </button>
      }
    >
      <div className="flex items-stretch gap-2">
        <code className="min-w-0 flex-1 rounded-xl border border-ink/10 bg-surface-2 px-3 py-2.5 font-mono text-[13px] break-all text-ink">{secret}</code>
        <button type="button" onClick={copy} className={`${BTN_SECONDARY} shrink-0 px-3.5`} aria-label="Copy secret">
          {copied ? <Check aria-hidden className="size-4 text-good" /> : <Copy aria-hidden className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 text-sm text-ink-2">
        The receiving system checks each request&apos;s X-Signature-256 header (HMAC-SHA256 of the body) with this secret.
      </p>
    </Modal>
  );
}

// ── Delivery log of one endpoint, cursor-paginated ──
function Deliveries({ endpoint }: { endpoint: WebhookEndpointDto }) {
  const [status, setStatus] = useState<"ALL" | WebhookDeliveryStatus>("ALL");
  const [cursors, setCursors] = useState<string[]>([]); // stack of cursors; empty = newest page
  const cursor = cursors[cursors.length - 1];
  const q = useWebhooksDeliveries(endpoint.id, { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}), ...(status === "ALL" ? {} : { status }) });
  const rows = q.data?.rows ?? [];

  return (
    <section aria-label={`Deliveries of ${endpoint.name}`} className={`${GLASS_SURFACE} flex flex-col gap-3 rounded-3xl p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-ink">Deliveries · {endpoint.name}</h2>
          <p className="text-sm text-muted">Kept for 7 days. Failed deliveries are retried up to 5 times.</p>
        </div>
        <Segmented
          label="Delivery status"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setCursors([]);
          }}
          options={[
            { value: "ALL", label: "All" },
            { value: "DELIVERED", label: "Delivered" },
            { value: "FAILED", label: "Failed" },
          ]}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-xs font-extrabold text-muted">
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">HTTP</th>
              <th className="px-3 py-2">Attempts</th>
              <th className="px-3 py-2">Latency</th>
              <th className="px-3 py-2">Event</th>
              <th className="px-3 py-2">Error</th>
            </tr>
          </thead>
          <tbody>
            {q.isLoading ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted">
                  Loading deliveries…
                </td>
              </tr>
            ) : q.isError ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-crit-ink">
                  {errMessage(q.error, "Couldn't load the deliveries.")}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted">
                  No deliveries{status !== "ALL" ? ` with status ${status.toLowerCase()}` : ""} yet. Send a test to see one here.
                </td>
              </tr>
            ) : (
              rows.map((d) => (
                <tr key={d.id} className="border-t border-ink/[0.08]">
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{fmtDateTime(d.createdAt)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={d.status === "DELIVERED" ? "good" : "crit"}>{d.status === "DELIVERED" ? "Delivered" : "Failed"}</Badge>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{d.httpStatus ?? "—"}</td>
                  <td className="px-3 py-2.5 tabular-nums">{d.attempts}</td>
                  <td className="px-3 py-2.5 tabular-nums">{d.latencyMs != null ? `${d.latencyMs} ms` : "—"}</td>
                  <td className="max-w-[160px] truncate px-3 py-2.5 font-mono text-xs text-muted" title={d.eventId ?? undefined}>
                    {d.eventId ?? "test"}
                  </td>
                  <td className="max-w-[240px] truncate px-3 py-2.5 text-xs text-crit-ink" title={d.error ?? undefined}>
                    {d.error ?? ""}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" disabled={cursors.length === 0} onClick={() => setCursors([])} className={SMALL_BTN}>
          Newest
        </button>
        <button type="button" disabled={cursors.length === 0} onClick={() => setCursors(cursors.slice(0, -1))} className={SMALL_BTN}>
          Newer
        </button>
        <button
          type="button"
          disabled={!q.data?.nextCursor}
          onClick={() => q.data?.nextCursor && setCursors([...cursors, q.data.nextCursor])}
          className={SMALL_BTN}
        >
          Older
        </button>
      </div>
    </section>
  );
}

function Filter({ k, children }: { k: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-1 text-xs">
      <span className="text-muted">{k}</span>
      <span className="font-bold text-ink-2">{children}</span>
    </span>
  );
}

// ── One endpoint row ──
function EndpointCard({
  w,
  selected,
  onSelect,
  onEdit,
  onSecret,
  onDelete,
}: {
  w: WebhookEndpointDto;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onSecret: (secret: string) => void;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<WebhookTestResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const test = useWebhooksTest({
    mutation: {
      onSuccess: (r) => {
        setError(null);
        setResult(r);
        void queryClient.invalidateQueries({ queryKey: [`/api/v1/webhooks/${w.id}/deliveries`] });
      },
      onError: (err) => {
        setResult(null);
        setError(errMessage(err, "The test could not be sent."));
      },
    },
  });
  const rotate = useWebhooksRotateSecret({
    mutation: {
      onSuccess: (r) => onSecret(r.secret),
      onError: (err) => setError(errMessage(err, "Could not rotate the secret.")),
    },
  });

  return (
    <article className={`${GLASS_SURFACE} flex flex-col gap-3 rounded-3xl p-5 ${selected ? "shadow-[0_0_0_2px_#6e56cf]" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-ink">{w.name}</h3>
            <Badge tone={w.enabled ? "good" : "off"}>{w.enabled ? "On" : "Off"}</Badge>
          </span>
          <span className="truncate font-mono text-[13px] text-ink-2" title={w.url}>
            {w.url}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={test.isPending} onClick={() => test.mutate({ id: w.id })} className={SMALL_BTN}>
            <Send aria-hidden className="size-3.5" /> {test.isPending ? "Sending…" : "Send test"}
          </button>
          <button type="button" aria-pressed={selected} onClick={onSelect} className={SMALL_BTN}>
            Deliveries
          </button>
          <button type="button" onClick={onEdit} className={SMALL_BTN} aria-label={`Edit ${w.name}`}>
            <Pencil aria-hidden className="size-3.5" /> Edit
          </button>
          <button type="button" disabled={rotate.isPending} onClick={() => rotate.mutate({ id: w.id })} className={SMALL_BTN}>
            <KeyRound aria-hidden className="size-3.5" /> New secret
          </button>
          <button type="button" onClick={onDelete} className={`${SMALL_BTN} text-crit-ink`} aria-label={`Delete ${w.name}`}>
            <Trash2 aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Filter k="Cameras">{w.cameraIds.length ? w.cameraIds.length : "All"}</Filter>
        <Filter k="Use cases">{w.useCases.length ? w.useCases.join(", ") : "All"}</Filter>
        <Filter k="Events">{w.eventTypes.length ? w.eventTypes.length : "All"}</Filter>
        <Filter k="From">
          <SeverityBadge severity={w.minSeverity} />
        </Filter>
        <Filter k="Timeout">{w.timeoutMs} ms</Filter>
      </div>
      {result && (
        <p
          role="status"
          className={`rounded-2xl px-3.5 py-2.5 text-sm font-semibold ${result.delivered ? "bg-good-bg text-good-ink" : "bg-crit-bg text-crit-ink"}`}
        >
          {result.delivered ? "Test delivered" : "Test failed"}
          {result.httpStatus != null ? ` · HTTP ${result.httpStatus}` : ""} · {result.latencyMs} ms
          {result.error ? ` · ${result.error}` : ""}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-crit-bg px-3.5 py-2.5 text-sm font-semibold text-crit-ink">
          {error}
        </p>
      )}
    </article>
  );
}

export function WebhooksPage() {
  const queryClient = useQueryClient();
  const listQuery = useWebhooksList();
  const catalogQuery = useUsecasesList();
  const catalog = (catalogQuery.data ?? []).filter((u) => u.assignable !== false);

  const [editing, setEditing] = useState<WebhookEndpointDto | "new" | null>(null);
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const [deleting, setDeleting] = useState<WebhookEndpointDto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = useWebhooksRemove({
    mutation: {
      onSuccess: () => {
        if (deleting?.id === selectedId) setSelectedId(null);
        setDeleting(null);
        void queryClient.invalidateQueries({ queryKey: ["/api/v1/webhooks"] });
      },
      onError: (err) => setDeleteError(errMessage(err, "Could not delete the webhook.")),
    },
  });

  const list = listQuery.data ?? [];
  const selected = list.find((w) => w.id === selectedId) ?? null;

  return (
    <RequireRole min="MANAGER">
      <SettingsTabs />
      <PageHeader title="Webhooks" subtitle="Send events to other systems the moment they happen, signed with a shared secret.">
        <a href={INTEGRATION_DOCS} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
          <BookOpen aria-hidden className="size-[18px]" /> Integration API
        </a>
        <button type="button" onClick={() => setEditing("new")} className={BTN_PRIMARY}>
          <Plus aria-hidden className="size-[18px]" /> New webhook
        </button>
      </PageHeader>
      <IntegrationTabs />

      <div className="flex flex-col gap-4">
        {listQuery.isLoading ? (
          <p className="py-12 text-center text-sm text-muted">Loading webhooks…</p>
        ) : listQuery.isError ? (
          <p className="py-12 text-center text-sm text-crit-ink">{errMessage(listQuery.error, "Couldn't load the webhooks.")}</p>
        ) : list.length === 0 ? (
          <div className={`${GLASS_SURFACE} flex flex-col items-center gap-3 rounded-3xl px-6 py-12 text-center`}>
            <Webhook aria-hidden className="size-8 text-accent" />
            <p className="max-w-md text-sm text-ink-2">No webhooks yet. Add one to post vehicle counts, capacity alerts and other events to your own system.</p>
            <button type="button" onClick={() => setEditing("new")} className={BTN_PRIMARY}>
              <Plus aria-hidden className="size-4" /> New webhook
            </button>
          </div>
        ) : (
          list.map((w) => (
            <EndpointCard
              key={w.id}
              w={w}
              selected={w.id === selectedId}
              onSelect={() => setSelectedId(w.id === selectedId ? null : w.id)}
              onEdit={() => setEditing(w)}
              onSecret={(value) => setSecret({ title: `New secret for ${w.name}`, value })}
              onDelete={() => {
                setDeleteError(null);
                setDeleting(w);
              }}
            />
          ))
        )}

        {selected && <Deliveries key={selected.id} endpoint={selected} />}
      </div>

      {editing && (
        <WebhookForm
          initial={editing === "new" ? null : editing}
          catalog={catalog}
          onClose={() => setEditing(null)}
          onCreated={(name, value) => {
            setEditing(null);
            setSecret({ title: `Secret for ${name}`, value });
          }}
        />
      )}
      {secret && <SecretModal title={secret.title} secret={secret.value} onClose={() => setSecret(null)} />}
      {deleting && (
        <Modal
          title={`Delete ${deleting.name}?`}
          subtitle={deleting.url}
          onClose={() => setDeleting(null)}
          footer={
            <>
              <button type="button" onClick={() => setDeleting(null)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: deleting.id })}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-crit px-[18px] text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 aria-hidden className="size-4" /> {remove.isPending ? "Deleting…" : "Delete"}
              </button>
            </>
          }
        >
          <p className="text-sm text-ink-2">Events stop being sent to this URL and its delivery log is removed. This cannot be undone.</p>
          {deleteError && (
            <p role="alert" className="mt-3 rounded-2xl bg-crit-bg px-3.5 py-2.5 text-sm font-semibold text-crit-ink">
              {deleteError}
            </p>
          )}
        </Modal>
      )}
    </RequireRole>
  );
}
