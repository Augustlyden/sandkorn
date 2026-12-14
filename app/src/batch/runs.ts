import type { LogEntry } from "../log/types.js";
import type { Change } from "./types.js";

export interface RunSummary {
  runId: string;
  kind: "preview" | "apply" | "undo";
  startedAt: string;
  description: string;
  variants: number;
  okRows: number;
  failedRows: number;
  skippedRows: number;
  appliedRows: number; 
  remaining: number;   
  revertsRunId?: string;
  canUndo: boolean;
}

export function changeKey(change: Change): string {
  return `${change.variantId ?? change.productId}|${change.field}|${change.locationId ?? ""}`;
}

export function restoredKeysByRun(logs: LogEntry[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const e of logs) {
    if (e.action === "undo" && e.status === "ok" && e.revertsRunId) {
      const keys = map.get(e.revertsRunId) ?? new Set<string>();
      keys.add(changeKey(e.change));
      map.set(e.revertsRunId, keys);
    }
  }
  return map;
}

export function remainingToUndo(
  runEntries: LogEntry[],
  restored: Set<string> | undefined
): LogEntry[] {
  return runEntries.filter(
    (e) =>
      e.action === "apply" &&
      e.status === "ok" &&
      !restored?.has(changeKey(e.change))
  );
}

export function summarizeRuns(logs: LogEntry[]): RunSummary[] {
  const groups = new Map<string, LogEntry[]>();
  for (const entry of logs) {
    const list = groups.get(entry.runId) ?? [];
    list.push(entry);
    groups.set(entry.runId, list);
  }

  const restored = restoredKeysByRun(logs);
  const summaries: RunSummary[] = [];

  for (const [runId, entries] of groups) {
    const kind = entries.some((e) => e.action === "undo")
      ? "undo"
      : entries.some((e) => e.action === "apply")
        ? "apply"
        : "preview";

    const executed = entries.filter((e) => e.action !== "preview");
    const appliedRows = entries.filter(
      (e) => e.action === "apply" && e.status === "ok"
    ).length;
    const remaining = remainingToUndo(entries, restored.get(runId)).length;

    summaries.push({
      runId,
      kind,
      startedAt: entries.map((e) => e.timestamp).sort()[0],
      description: entries[0].description,
      variants: new Set(entries.map((e) => e.change.variantId ?? e.change.productId)).size,
      okRows: executed.filter((e) => e.status === "ok").length,
      failedRows: executed.filter((e) => e.status === "error").length,
      skippedRows: executed.filter((e) => e.status === "skipped").length,
      appliedRows,
      remaining,
      revertsRunId: entries.find((e) => e.revertsRunId)?.revertsRunId,
      canUndo: kind === "apply" && remaining > 0,
    });
  }

  return summaries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}