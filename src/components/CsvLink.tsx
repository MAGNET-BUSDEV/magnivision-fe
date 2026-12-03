import { Download } from "lucide-react";

// A plain download link to an /api/v1/exports CSV: the browser sends the session cookie. URLSearchParams encodes
// the '+' of '+07:00' as %2B, which the API needs.
export function CsvLink({ path, params }: { path: string; params: Record<string, string | undefined> }) {
  const qs = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined && e[1] !== ""),
  );
  return (
    <a
      href={`${path}?${qs}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold whitespace-nowrap text-ink transition-colors hover:bg-white"
    >
      <Download aria-hidden className="size-[18px]" />
      Export CSV
    </a>
  );
}
