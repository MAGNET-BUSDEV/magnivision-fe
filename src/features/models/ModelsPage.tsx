"use client";

import { useState } from "react";
import {
  Cpu,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCw,
  Trash2,
  Play,
  FileCheck,
  RefreshCw,
  AlertTriangle,
  Layers,
} from "lucide-react";
import {
  useModelsList,
  useModelsUpload,
  useModelsRescan,
  useModelsValidate,
  useModelsConvert,
  useModelsRemove,
} from "@/api/generated/models/models";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast } from "@/auth/roles";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table, Badge, Mono } from "@/components/ui";
import { ApiError } from "@/api/http";
import { useQueryClient } from "@tanstack/react-query";
import { SetupTabs } from "@/components/client";

const ONE_GIB = 1024 * 1024 * 1024; // 1 GiB

export function ModelsPage() {
  const queryClient = useQueryClient();
  const { me } = useMe();
  const isSuperadmin = roleAtLeast(me?.role ?? "USER", "SUPERADMIN");

  // Models list query with conditional 3s polling for active tasks
  const modelsQuery = useModelsList({
    query: {
      refetchInterval: (query) => {
        const data = query.state.data;
        if (!data || !Array.isArray(data)) return false;
        const hasActive = data.some(
          (m) => m.status === "VALIDATING" || m.status === "CONVERTING"
        );
        return hasActive ? 3000 : false;
      },
    },
  });

  // Upload Form state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modelName, setModelName] = useState("");
  const [modelVersion, setModelVersion] = useState("");
  const [modelNotes, setModelNotes] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Action status / feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [rescanResult, setRescanResult] = useState<string | null>(null);
  const [deletingModel, setDeletingModel] = useState<{ id: string; name: string } | null>(null);

  const uploadMutation = useModelsUpload({
    mutation: {
      onSuccess: () => {
        setUploadSuccess(true);
        setSelectedFile(null);
        setModelName("");
        setModelVersion("");
        setModelNotes("");
        setUploadError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/models`] });
        setTimeout(() => setUploadSuccess(false), 4000);
      },
      onError: (err) => {
        setUploadSuccess(false);
        if (err instanceof ApiError) {
          if (err.code === "TOO_LARGE" || err.statusCode === 413) {
            setUploadError("The file is larger than the 1 GiB limit (TOO_LARGE).");
          } else {
            setUploadError(err.message || "Could not upload the model file.");
          }
        } else {
          setUploadError("Something went wrong while uploading the model.");
        }
      },
    },
  });

  const rescanMutation = useModelsRescan({
    mutation: {
      onSuccess: (data) => {
        setRescanResult(
          `Rescan done: ${data.added.length} new models added, ${data.skipped.length} files skipped.`
        );
        queryClient.invalidateQueries({ queryKey: [`/api/v1/models`] });
        setTimeout(() => setRescanResult(null), 5000);
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setActionError(`Rescan failed: ${err.message}`);
        }
      },
    },
  });

  const validateMutation = useModelsValidate({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/v1/models`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setActionError(`Validation failed: ${err.message}`);
        }
      },
    },
  });

  const convertMutation = useModelsConvert({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/v1/models`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          setActionError(`Conversion failed: ${err.message}`);
        }
      },
    },
  });

  const removeMutation = useModelsRemove({
    mutation: {
      onSuccess: () => {
        setDeletingModel(null);
        setActionError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/models`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.code === "MODEL_IN_USE" || err.statusCode === 409) {
            setActionError(
              `A camera is using this model, so it can't be deleted: ${err.message}`
            );
          } else {
            setActionError(err.message || "Could not delete the model.");
          }
        } else {
          setActionError("Something went wrong while deleting the model.");
        }
      },
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".onnx")) {
      setUploadError("Only .onnx model files are accepted.");
      setSelectedFile(null);
      return;
    }

    if (file.size > ONE_GIB) {
      setUploadError("The file is larger than 1 GiB (TOO_LARGE).");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    if (!modelName) {
      setModelName(file.name.replace(/\.onnx$/i, ""));
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    uploadMutation.mutate({
      data: {
        file: selectedFile,
        name: modelName.trim() || undefined,
        version: modelVersion.trim() || undefined,
        notes: modelNotes.trim() || undefined,
      },
    });
  };

  const models = modelsQuery.data ?? [];

  return (
    <RequireRole min="MANAGER">
      <SetupTabs />
      <PageHeader
        title="AI models"
        subtitle="Detection models available to cameras, with their validation and conversion status."
      >
        {isSuperadmin && (
          <button
            type="button"
            disabled={rescanMutation.isPending}
            onClick={() => {
              setActionError(null);
              rescanMutation.mutate();
            }}
            className="inline-flex items-center gap-1.5 min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${rescanMutation.isPending ? "animate-spin" : ""}`} />
            {rescanMutation.isPending ? "Scanning folder…" : "Rescan model folder"}
          </button>
        )}
      </PageHeader>

      {rescanResult && (
        <div className="mb-6 inline-flex w-full items-center gap-2 rounded-2xl border border-violet-200 bg-violet-100 p-4 text-xs font-bold text-forest">
          <CheckCircle2 className="size-4 text-forest" />
          <span>{rescanResult}</span>
        </div>
      )}

      {actionError && (
        <div role="alert" className="mb-6 rounded-2xl border border-crit/25 bg-crit-bg p-4 text-xs font-bold text-crit-ink">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-crit" />
            <span>{actionError}</span>
          </div>
        </div>
      )}

      {/* Upload Model Card (SUPERADMIN only) */}
      {isSuperadmin && (
        <div className="mb-6">
          <Card
            title="Upload an AI model (.onnx)"
            subtitle="ONNX files only, up to 1 GiB each"
          >
            {uploadSuccess && (
              <div className="mb-4 inline-flex w-full items-center gap-2 rounded-xl border border-good/25 bg-good-bg p-3 text-xs font-bold text-good">
                <CheckCircle2 className="size-4 text-good" />
                <span>Model uploaded. It is queued for automatic validation.</span>
              </div>
            )}

            {uploadError && (
              <div role="alert" className="mb-4 rounded-xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                {uploadError}
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <label htmlFor="model-file-input" className="block text-[13px] font-extrabold text-ink">
                    ONNX model file <span className="text-crit">*</span>
                  </label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <input
                      id="model-file-input"
                      type="file"
                      accept=".onnx"
                      onChange={handleFileChange}
                      className="block w-full text-xs text-ink file:mr-4 file:rounded-xl file:border-0 file:bg-violet-100 file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-forest hover:file:bg-violet-200 cursor-pointer"
                    />
                  </div>
                  {selectedFile && (
                    <p className="mt-1 text-[11px] font-bold text-forest">
                      File size: {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="model-name-input" className="block text-[13px] font-extrabold text-ink">
                    Model name
                  </label>
                  <input
                    id="model-name-input"
                    type="text"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="e.g. yolov8n_people"
                    className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label htmlFor="model-ver-input" className="block text-[13px] font-extrabold text-ink">
                    Model version
                  </label>
                  <input
                    id="model-ver-input"
                    type="text"
                    value={modelVersion}
                    onChange={(e) => setModelVersion(e.target.value)}
                    placeholder="e.g. 1.0.0"
                    className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label htmlFor="model-notes-input" className="block text-[13px] font-extrabold text-ink">
                    Notes / dataset
                  </label>
                  <input
                    id="model-notes-input"
                    type="text"
                    value={modelNotes}
                    onChange={(e) => setModelNotes(e.target.value)}
                    placeholder="Trained on the site dataset"
                    className="mt-1.5 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={!selectedFile || uploadMutation.isPending}
                  className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
                >
                  <UploadCloud className="size-4" />
                  {uploadMutation.isPending ? "Uploading…" : "Upload model"}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Models Table Card */}
      <Card
        title={`Models (${models.length})`}
        subtitle="Models that are VALIDATING or CONVERTING refresh every 3 seconds"
      >
        <Table
          head={[
            "ID and name",
            "Format and source",
            "Status",
            "Object classes",
            "Inference latency",
            "Actions",
          ]}
          rows={models.map((m) => {
            const validation = m.validation as {
              ok?: boolean;
              latencyMs?: number;
              device?: string;
              error?: string;
            } | null;

            return [
              <div key="name" className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-forest">{m.name}</span>
                  {m.version && (
                    <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold text-ink-2">
                      v{m.version}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted">
                  <Mono>{m.id}</Mono>
                </span>
                {m.notes && <p className="mt-0.5 text-[10px] text-muted italic">{m.notes}</p>}
              </div>,

              <div key="format" className="flex flex-col gap-1">
                <span className="font-mono text-xs font-bold text-ink">{m.format}</span>
                <span className="rounded-md bg-off-bg px-1.5 py-0.5 text-[10px] font-bold text-muted w-fit">
                  {m.source}
                </span>
              </div>,

              <div key="status" className="flex flex-col gap-1">
                {m.status === "READY" && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-good">
                    <CheckCircle2 className="size-3.5" /> Ready
                  </span>
                )}
                {m.status === "VALIDATING" && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-gold-ink">
                    <RotateCw className="size-3.5 animate-spin" /> Memvalidasi...
                  </span>
                )}
                {m.status === "CONVERTING" && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-info">
                    <RotateCw className="size-3.5 animate-spin" /> Mengonversi...
                  </span>
                )}
                {m.status === "UPLOADED" && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-muted">
                    <Clock className="size-3.5" /> Waiting for validation
                  </span>
                )}
                {m.status === "FAILED" && (
                  <div className="flex flex-col">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-crit">
                      <AlertCircle className="size-3.5" /> Failed
                    </span>
                    {validation?.error && (
                      <span className="text-[10px] text-crit line-clamp-2" title={validation.error}>
                        {validation.error}
                      </span>
                    )}
                  </div>
                )}
              </div>,

              <div key="classes" className="flex flex-col">
                {m.classNames && m.classNames.length > 0 ? (
                  <>
                    <span className="text-xs font-bold text-ink">
                      {m.classNames.length} Kelas
                    </span>
                    <span className="text-[10px] text-muted line-clamp-1" title={m.classNames.join(", ")}>
                      {m.classNames.join(", ")}
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted">—</span>
                )}
              </div>,

              <div key="latency" className="flex flex-col">
                {validation?.latencyMs !== undefined ? (
                  <>
                    <span className="text-xs font-extrabold text-forest">
                      {validation.latencyMs.toFixed(1)} ms
                    </span>
                    {validation.device && (
                      <span className="text-[10px] text-muted">{validation.device}</span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-muted">—</span>
                )}
              </div>,

              <div key="actions" className="flex items-center gap-1.5">
                {isSuperadmin && (
                  <>
                    <button
                      type="button"
                      title="Run validation"
                      disabled={validateMutation.isPending || m.status === "VALIDATING"}
                      onClick={() => {
                        setActionError(null);
                        validateMutation.mutate({ id: m.id });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink-2 hover:border-violet-200 hover:bg-violet-50 disabled:opacity-40"
                    >
                      <FileCheck className="size-3.5 text-forest" />
                      <span>Validate</span>
                    </button>

                    {m.format === "PT" && (
                      <button
                        type="button"
                        title="Convert PyTorch (.pt) to ONNX"
                        disabled={convertMutation.isPending || m.status === "CONVERTING"}
                        onClick={() => {
                          setActionError(null);
                          convertMutation.mutate({ id: m.id });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-violet-100 px-2.5 py-1.5 text-xs font-bold text-forest hover:bg-violet-200 disabled:opacity-40"
                      >
                        <RotateCw className="size-3.5" />
                        <span>Convert</span>
                      </button>
                    )}

                    <button
                      type="button"
                      title="Delete model"
                      onClick={() => {
                        setDeletingModel({ id: m.id, name: m.name });
                        setActionError(null);
                      }}
                      className="grid size-8 place-items-center rounded-xl text-muted hover:bg-crit-bg hover:text-crit"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </>
                )}
              </div>,
            ];
          })}
          empty={
            modelsQuery.isLoading
              ? "Loading AI models…"
              : models.length === 0
              ? "No AI models yet."
              : undefined
          }
        />
      </Card>

      {/* Delete Model Confirmation Modal */}
      {deletingModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center gap-3 text-crit">
              <AlertTriangle className="size-6 text-crit" />
              <div>
                <h3 className="text-base font-extrabold text-ink">Delete AI model?</h3>
                <p className="text-xs font-semibold text-muted">ID: {deletingModel.id}</p>
              </div>
            </div>

            <p className="mt-4 text-xs font-semibold text-ink-2 leading-relaxed">
              Delete <strong className="text-ink">{deletingModel.name}</strong>? This cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingModel(null)}
                className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate({ id: deletingModel.id })}
                className="rounded-xl bg-crit px-4 py-2 text-xs font-extrabold text-white hover:bg-crit disabled:opacity-50"
              >
                {removeMutation.isPending ? "Deleting…" : "Delete model"}
              </button>
            </div>
          </div>
        </div>
      )}
    </RequireRole>
  );
}
