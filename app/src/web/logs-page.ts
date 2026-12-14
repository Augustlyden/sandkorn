import type { Request, Response } from "express";
import { readLogs } from "../log/logger.js";
import { escapeHtml, formatTime, layout } from "./html.js";
import { paginate } from "./paginate.js";

const ACTIONS = ["preview", "apply", "undo"];
const PAGE_SIZE = 50;

interface Filters {
  action: string;
  run: string;
}

function buildUrl(filters: Filters, page: number): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.run) params.set("run", filters.run);
  params.set("page", String(page));
  return `/logs?${params.toString()}`;
}

function renderPager(filters: Filters, page: number, totalPages: number): string {
  const link = (label: string, target: number, enabled: boolean) =>
    enabled
      ? `<a href="${escapeHtml(buildUrl(filters, target))}">${label}</a>`
      : `<span class="disabled">${label}</span>`;

  return `<p class="pager">
    ${link("« First", 1, page > 1)}
    ${link("‹ Prev", page - 1, page > 1)}
    <span>Page ${page} of ${totalPages}</span>
    ${link("Next ›", page + 1, page < totalPages)}
    ${link("Last »", totalPages, page < totalPages)}
  </p>`;
}

export async function showLogs(req: Request, res: Response) {
  const filters: Filters = {
    action: typeof req.query.action === "string" ? req.query.action : "",
    run: typeof req.query.run === "string" ? req.query.run : "",
  };

  let logs = await readLogs(); // newest first
  if (filters.action) logs = logs.filter((e) => e.action === filters.action);
  if (filters.run) logs = logs.filter((e) => e.runId === filters.run);

  const result = paginate(logs, req.query.page, PAGE_SIZE);

  const filterLinks =
    `<p>Filter: <a href="/logs">all</a> ` +
    ACTIONS.map((a) => `<a href="/logs?action=${a}">${a}</a>`).join(" ") +
    `</p>`;

  const rows = result.items
    .map(
      (e) => `<tr>
        <td>${escapeHtml(formatTime(e.timestamp))}</td>
        <td><a href="/logs?run=${encodeURIComponent(e.runId)}"><code>${escapeHtml(e.runId.slice(0, 8))}</code></a></td>
        <td>${escapeHtml(e.action)}</td>
        <td class="${escapeHtml(e.status)}">${escapeHtml(e.status)}</td>
        <td>${escapeHtml(e.description)}</td>
        <td><code>${escapeHtml((e.change.variantId ?? e.change.productId).split("/").pop())}</code></td>
        <td>${escapeHtml(e.change.field)}</td>
        <td>${escapeHtml(e.change.oldValue ?? "–")} → ${escapeHtml(e.change.newValue ?? "–")}</td>
        <td>${escapeHtml(e.change.field)}${e.change.locationId ? ` @ ${escapeHtml(e.change.locationId.split("/").pop())}` : ""}</td>
        <td>${escapeHtml(e.error ?? "")}</td>
      </tr>`
    )
    .join("");

  const pager = renderPager(filters, result.page, result.totalPages);

  const table = result.total
    ? `${pager}
       <table>
        <thead><tr>
          <th>Time</th><th>Run</th><th>Action</th><th>Status</th>
          <th>Description</th><th>Target</th><th>Field</th><th>Change</th><th>Error</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${pager}`
    : "<p>No log entries yet.</p>";

  res.send(
    layout("Logs", filterLinks + `<p>${result.total} entries</p>` + table)
  );
}