import type { SupabaseClient } from "@supabase/supabase-js";

// Shared by the Activity Logs page and its download, so a file always holds
// exactly what the filtered list shows.

// Entity types written by logAudit across the app.
export const ENTITIES = [
  "project",
  "plot",
  "plot_category",
  "booking",
  "payment",
  "registration",
  "request",
  "customer",
  "coupon",
  "user",
  "report",
] as const;

export interface AuditRow {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  entity: string;
  entity_id: string | null;
  action: string;
  details: string | null;
  created_at: string;
}

export interface ActivityFilters {
  q: string;
  entity: string;
  actor: string;
}

export function parseActivityFilters(raw: {
  q?: string | null;
  entity?: string | null;
  actor?: string | null;
}): ActivityFilters {
  return {
    q: (raw.q ?? "").trim(),
    entity: ENTITIES.includes((raw.entity ?? "") as (typeof ENTITIES)[number]) ? (raw.entity as string) : "",
    actor: (raw.actor ?? "").trim(),
  };
}

export function auditLogQuery(
  sb: SupabaseClient,
  { q, entity, actor }: ActivityFilters,
  options?: { count: "exact" },
) {
  let query = sb
    .from("audit_log")
    .select("id, actor_id, actor_name, entity, entity_id, action, details, created_at", options)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (entity) query = query.eq("entity", entity);
  if (actor) query = query.eq("actor_id", actor);
  if (q) {
    const like = `%${q}%`;
    query = query.or(
      `actor_name.ilike.${like},action.ilike.${like},entity.ilike.${like},details.ilike.${like}`,
    );
  }
  return query;
}
