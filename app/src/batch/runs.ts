import type { LogEntry } from "../log/types.js";

export interface RunSummary {
  runId: string;
  kind: "preview" | "apply" | "undo";
  startedAt: string;
  description: string;
  variants: number;
  okRows: number;
  failedRows: number;
  revertsRunId?: string;
  undone: boolean;
  canUndo: boolean;
}

export function summarizeRuns(logs: LogEntry[]): RunSummary[] {
  const groups = new Map<string, LogEntry[]>();
  for (const entry of logs) {
    const list = groups.get(entry.runId) ?? [];
    list.push(entry);
    groups.set(entry.runId, list);
  }

  const undoneRunIds = new Set<string>();
  for (const entry of logs) {
    if (entry.action === "undo" && entry.status === "ok" && entry.revertsRunId) {
      undoneRunIds.add(entry.revertsRunId);
    }
  }

  const summaries: RunSummary[] = [];
  for (const [runId, entries] of groups) {
    const kind = entries.some((e) => e.action === "undo")
      ? "undo"
      : entries.some((e) => e.action === "apply")
        ? "apply"
        : "preview";

    const executed = entries.filter((e) => e.action !== "preview");
    const okRows = executed.filter((e) => e.status === "ok").length;
    const failedRows = executed.filter((e) => e.status === "error").length;
    const undone = undoneRunIds.has(runId);

    summaries.push({
      runId,
      kind,
      startedAt: entries.map((e) => e.timestamp).sort()[0], // ISO strings sort correctly
      description: entries[0].description,
      variants: new Set(entries.map((e) => e.change.variantId)).size,
      okRows,
      failedRows,
      revertsRunId: entries.find((e) => e.revertsRunId)?.revertsRunId,
      undone,
      canUndo: kind === "apply" && okRows > 0 && !undone,
    });
  }

  return summaries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}