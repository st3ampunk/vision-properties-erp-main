import ExcelJS from "exceljs";
import { IST_OFFSET_MS } from "@/lib/reports/period";
import type { AuditRow } from "./filters";

// The downloaded Activity Logs file: one plain table, newest first, with the
// time in IST (the server may run in UTC).

const HEADERS = ["When (IST)", "Who", "Action", "Type", "Details", "Record ID"];
const WIDTHS = [21, 26, 18, 14, 80, 38];

const label = (v: string) => v.replace(/_/g, " ");

// The same wall-clock shift lib/reports/workbook.ts uses: ExcelJS writes a Date
// as UTC, so adding 5:30 makes the cell show IST.
const istDate = (iso: string) => new Date(new Date(iso).getTime() + IST_OFFSET_MS);

function textCells(r: AuditRow): string[] {
  return [r.actor_name ?? "System", label(r.action), label(r.entity), r.details ?? "", r.entity_id ?? ""];
}

export function buildActivityWorkbook(rows: AuditRow[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Vision Properties ERP";
  const ws = wb.addWorksheet("Activity Logs", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = HEADERS.map((header, i) => ({ header, width: WIDTHS[i] }));
  ws.getColumn(1).numFmt = "dd-mmm-yyyy hh:mm:ss";

  const head = ws.getRow(1);
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF3F8" } };
  });

  for (const r of rows) ws.addRow([istDate(r.created_at), ...textCells(r)]);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: HEADERS.length } };
  return wb;
}

// A cell starting with one of these runs as a formula when a CSV is opened in
// Excel, and names and remarks here are typed by users. The leading apostrophe
// keeps it as text.
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildActivityCsv(rows: AuditRow[]): string {
  const lines = rows.map((r) =>
    [istDate(r.created_at).toISOString().slice(0, 19).replace("T", " "), ...textCells(r)].map(csvCell).join(","),
  );
  // The BOM is what makes Excel read the file as UTF-8; without it ₹ turns to junk.
  return "﻿" + [HEADERS.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
}
