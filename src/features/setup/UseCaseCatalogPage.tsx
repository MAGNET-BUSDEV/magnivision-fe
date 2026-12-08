"use client";

import Link from "next/link";
import { useUsecasesList } from "@/api/generated/usecases/usecases";
import { RequireRole } from "@/auth/RequireRole";
import { Badge, Card, PageHeader, Table } from "@/components/ui";
import { SetupTabs } from "@/components/client";
import { reportHref } from "@/usecases/report-routes";

// AI setup › Use case catalog: what the site can run, the licence and how much of the quota is used
// (GET /usecases: licensed, quota, used). Buying or extending a licence is not in the API yet (docs/BE-REQUESTS.md).

export function UseCaseCatalogPage() {
  const q = useUsecasesList();
  const list = (q.data ?? []).filter((u) => u.assignable !== false);

  const rows = list.map((u) => {
    const quota = u.quota == null ? "Unlimited" : `${u.used} of ${u.quota}`;
    const full = u.quota != null && u.used >= u.quota;
    return [
      <span key="n" className="flex max-w-[420px] flex-col whitespace-normal">
        <span className="font-extrabold text-ink">{u.label}</span>
        <span className="text-xs text-muted">{u.description}</span>
      </span>,
      <span key="c" className="text-ink-2">{u.category}</span>,
      u.licensed ? <Badge key="l" tone="good">Licensed</Badge> : <Badge key="l" tone="off">Not licensed</Badge>,
      <span key="q" className={full ? "font-bold text-gold-ink" : ""}>{quota}{full ? " · full" : ""}</span>,
      <span key="e" className="text-ink-2">{u.events.length} events · {u.metrics.length} metrics</span>,
      <Link key="r" href={reportHref(u.id)} className="font-bold text-accent hover:underline">
        Report
      </Link>,
    ];
  });

  return (
    <RequireRole min="MANAGER">
      <SetupTabs />
      <PageHeader
        title="Use case catalog"
        subtitle="Every AI use case this site can run, its licence and how many cameras use it. A camera runs up to 4."
      />
      <Card>
        <Table
          head={["Use case", "Category", "Licence", "Cameras using it", "Data", ""]}
          rows={rows}
          empty={q.isLoading ? "Loading use cases…" : "No use cases available."}
        />
      </Card>
    </RequireRole>
  );
}
