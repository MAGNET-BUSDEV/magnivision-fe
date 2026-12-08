"use client";

import { useState } from "react";
import {
  Key,
  Plus,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Ban,
  X,
  ShieldCheck,
} from "lucide-react";
import {
  useApiTokensList,
  useApiTokensCreate,
  useApiTokensRevoke,
} from "@/api/generated/api-tokens/api-tokens";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table, Mono } from "@/components/ui";
import { IntegrationTabs, SettingsTabs } from "@/components/client";
import { ApiError } from "@/api/http";
import { fmtLocalTime, siteZoneLabel } from "@/lib/time";
import { useQueryClient } from "@tanstack/react-query";
import type { Role } from "@/auth/roles";
import type { ApiTokenDto } from "@/api/generated/magniVisionAPI.schemas";

export function ApiTokensPage() {
  const queryClient = useQueryClient();
  const tokensQuery = useApiTokensList();

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [tokenName, setTokenName] = useState("");
  const [tokenRole, setTokenRole] = useState<Role>("USER");
  const [createError, setCreateError] = useState<string | null>(null);

  // Once-shown newly generated token
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Revoke confirmation modal state
  const [revokingToken, setRevokingToken] = useState<ApiTokenDto | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const createMutation = useApiTokensCreate({
    mutation: {
      onSuccess: (data) => {
        setTokenName("");
        setTokenRole("USER");
        setCreateError(null);
        setGeneratedToken(data.token);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/api-tokens`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setCreateError(err.message || "Could not create the API token.");
        } else {
          setCreateError("Something went wrong.");
        }
      },
    },
  });

  const revokeMutation = useApiTokensRevoke({
    mutation: {
      onSuccess: () => {
        setRevokingToken(null);
        setRevokeError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/api-tokens`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setRevokeError(err.message || "Could not revoke the API token.");
        } else {
          setRevokeError("Something went wrong.");
        }
      },
    },
  });

  const handleCopy = () => {
    if (!generatedToken) return;
    navigator.clipboard.writeText(generatedToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    createMutation.mutate({
      data: {
        name: tokenName.trim(),
        role: tokenRole,
      },
    });
  };

  const tokens = tokensQuery.data ?? [];

  return (
    <RequireRole min="SUPERADMIN">
      <SettingsTabs />
      <PageHeader
        title="Token API"
        subtitle="Access keys for other systems like POS, lobby screens and BI. A token acts with the role you pick."
      >
        <button
          type="button"
          onClick={() => {
            setCreateOpen(true);
            setGeneratedToken(null);
            setCreateError(null);
          }}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition-colors hover:bg-accent-hover"
        >
          <Plus className="size-4" />
          Create API token
        </button>
      </PageHeader>
      <IntegrationTabs />

      <Card
        title={`API tokens (${tokens.length})`}
        subtitle="A revoked token can no longer be used by outside systems"
      >
        <Table
          head={["Name", "Prefix", "Role", "Status", "Last used", "Created", "Actions"]}
          rows={tokens.map((t) => {
            const isRevoked = Boolean(t.revokedAt);

            return [
              <div key="name" className="flex flex-col">
                <span className="font-extrabold text-forest">{t.name}</span>
                <span className="text-[11px] text-muted">
                  <Mono>{t.id}</Mono>
                </span>
              </div>,

              <span key="prefix" className="text-xs font-mono font-bold text-ink">
                {t.prefix}…
              </span>,

              <div key="role">
                {t.role === "SUPERADMIN" ? (
                  <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-extrabold text-purple-800">
                    SUPERADMIN
                  </span>
                ) : t.role === "MANAGER" ? (
                  <span className="rounded-full bg-forest/15 px-2.5 py-0.5 text-xs font-extrabold text-forest">
                    MANAGER
                  </span>
                ) : (
                  <span className="rounded-full bg-off-bg px-2.5 py-0.5 text-xs font-bold text-muted">
                    USER
                  </span>
                )}
              </div>,

              <div key="status">
                {isRevoked ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-crit">
                    <Ban className="size-3.5" /> Revoked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-good">
                    <ShieldCheck className="size-3.5" /> Active
                  </span>
                )}
              </div>,

              <span key="lastUsed" className="text-xs text-muted">
                {t.lastUsedAt ? `${fmtLocalTime(t.lastUsedAt)} ${siteZoneLabel()}` : "Never"}
              </span>,

              <span key="created" className="text-xs text-muted">
                {fmtLocalTime(t.createdAt)} {siteZoneLabel()}
              </span>,

              <div key="actions">
                {!isRevoked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRevokingToken(t);
                      setRevokeError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-crit/25 bg-crit-bg px-2.5 py-1.5 text-xs font-bold text-crit hover:bg-crit-bg"
                  >
                    <Ban className="size-3.5" />
                    <span>Revoke</span>
                  </button>
                ) : (
                  <span className="text-xs text-muted">—</span>
                )}
              </div>,
            ];
          })}
          empty={
            tokensQuery.isLoading
              ? "Loading API tokens…"
              : tokens.length === 0
              ? "No API tokens yet."
              : undefined
          }
        />
      </Card>

      {/* Create Token Dialog */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Key className="size-5 text-forest" />
                <h3 className="text-base font-extrabold text-ink">New API token</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setGeneratedToken(null);
                }}
                className="text-muted hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Generated Token Revealed View */}
            {generatedToken ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-warn/25 bg-warn-bg p-4 text-xs font-bold text-gold-ink flex items-start gap-3">
                  <ShieldAlert className="size-5 shrink-0 text-gold-ink mt-0.5" />
                  <div>
                    <p className="font-extrabold text-sm">Save this token now</p>
                    <p className="mt-1 font-semibold leading-relaxed">
                      For security, this token is <strong>shown only once</strong>. If you close this dialog without copying it, you will need to create a new token.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-extrabold text-ink">
                    API credential token
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedToken}
                      className="w-full rounded-xl border border-line bg-forest-dark p-3 font-mono text-xs font-bold text-lime select-all focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover"
                    >
                      {copied ? <Check className="size-4 text-lime" /> : <Copy className="size-4" />}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateOpen(false);
                      setGeneratedToken(null);
                    }}
                    className="min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover"
                  >
                    I have saved the token
                  </button>
                </div>
              </div>
            ) : (
              /* Create Form */
              <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
                {createError && (
                  <div role="alert" className="rounded-xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                    {createError}
                  </div>
                )}

                <div>
                  <label className="block text-[13px] font-extrabold text-ink">
                    Token name <span className="text-crit">*</span>
                  </label>
                  <p className="text-[11px] text-muted mb-1">What it is for, or the client system (e.g. West gate POS)</p>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    placeholder="West gate POS"
                    className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-extrabold text-ink">
                    Token access role
                  </label>
                  <select
                    value={tokenRole}
                    onChange={(e) => setTokenRole(e.target.value as Role)}
                    className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="USER">USER (reads reports and status only)</option>
                    <option value="MANAGER">MANAGER (can manage cameras and zones)</option>
                    <option value="SUPERADMIN">SUPERADMIN (full access to every API endpoint)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
                  >
                    {createMutation.isPending ? "Creating…" : "Create and show token"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Revoke Confirmation Modal */}
      {revokingToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center gap-3 text-crit">
              <AlertTriangle className="size-6 text-crit" />
              <h3 className="text-base font-extrabold text-ink">Revoke API token?</h3>
            </div>

            <p className="mt-4 text-xs font-semibold text-ink-2 leading-relaxed">
              Revoke <strong className="text-ink">{revokingToken.name}</strong>? Apps and integrations that use this token lose access right away. This cannot be undone.
            </p>

            {revokeError && (
              <div role="alert" className="mt-3 rounded-xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                {revokeError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokingToken(null)}
                className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate({ id: revokingToken.id })}
                className="rounded-xl bg-crit px-4 py-2 text-xs font-extrabold text-white hover:bg-crit disabled:opacity-50"
              >
                {revokeMutation.isPending ? "Revoking…" : "Revoke token"}
              </button>
            </div>
          </div>
        </div>
      )}
    </RequireRole>
  );
}
