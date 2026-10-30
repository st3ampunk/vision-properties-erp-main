import { requirePage } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { captureError } from "@/lib/errors/capture";
import { IST_OFFSET_MS } from "@/lib/reports/period";
import { can } from "@/lib/roles";
import { getSupabase } from "@/lib/supabase";
import { buildActivityCsv, buildActivityWorkbook } from "../export-file";
import { auditLogQuery, parseActivityFilters, type AuditRow } from "../filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH = 1000; // PostgREST returns at most this many rows per request.

// Activity Logs download, with the same filters as the page:
//   /activity/export?format=xlsx&q=refund&entity=booking&actor=<user id>
//
// A route handler is not wrapped by the app layout, so Page Config and the
// page's Admin-only check are both enforced here. The path deliberately does not
// end in .xlsx: the middleware skips such paths, and with it the session gate.
export async function GET(req: Request): Promise<Response> {
  const { user } = await requirePage("activity");
  if (!can(user.role, "manage_users")) return text(403, "Activity Logs are not available to your account.");

  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const filters = parseActivityFilters({
    q: url.searchParams.get("q"),
    entity: url.searchParams.get("entity"),
    actor: url.searchParams.get("actor"),
  });

  try {
    const sb = getSupabase();
    // Paged, because the log outgrows a single response. Pinned to this moment so
    // an action logged mid-download can't shift the pages and repeat a row.
    const startedAt = new Date().toISOString();
    const rows: AuditRow[] = [];
    for (;;) {
      const { data, error } = await auditLogQuery(sb, filters)
        .lte("created_at", startedAt)
        .range(rows.length, rows.length + BATCH - 1);
      if (error) throw new Error(error.message);
      rows.push(...((data ?? []) as AuditRow[]));
      if (!data || data.length < BATCH) break;
    }

    const body =
      format === "csv"
        ? new TextEncoder().encode(buildActivityCsv(rows))
        : new Uint8Array((await buildActivityWorkbook(rows).xlsx.writeBuffer()) as ArrayBuffer);

    const applied = [
      filters.q && `search "${filters.q}"`,
      filters.entity && `type ${filters.entity}`,
      filters.actor && `person ${filters.actor}`,
    ].filter(Boolean);
    // The log names customers and staff — every download of it is logged too.
    await logAudit(
      user,
      "report",
      null,
      "export",
      `Activity Logs · ${format} · ${rows.length} rows${applied.length ? ` · ${applied.join(", ")}` : ""}`,
    );

    const today = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
    return new Response(body, {
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="vision-activity-logs-${today}.${format}"`,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (err) {
    // Never hand over a partial file: a log that silently lost rows would be trusted.
    const { shortId, eventId } = await captureError(err, {
      module: "activity",
      route: "/activity/export",
      httpMethod: "GET",
      httpStatus: 500,
      context: { format, entity: filters.entity },
    });
    return text(500, `Couldn't build the file. Please try again; if it keeps failing, quote ${shortId ?? eventId}.`);
  }
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
