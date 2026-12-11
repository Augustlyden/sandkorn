import { appendLog, newLogEntry, newRunId, readLogs } from "../log/logger.js";
import { getCurrentVariantValues } from "../shopify/variants.js";
import { applyChanges } from "./apply.js";
import { toCents } from "./money.js";
import { remainingToUndo, restoredKeysByRun } from "./runs.js";
import type { Change } from "./types.js";

export class UndoError extends Error {}

const inProgress = new Set<string>();

function sameMoney(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return a == null && b == null;
  return toCents(a) === toCents(b);
}

function reversed(change: Change): Change {
  return { ...change, oldValue: change.newValue, newValue: change.oldValue };
}

export async function undoRun(runId: string) {
  if (inProgress.has(runId)) {
    throw new UndoError("An undo of this run is already in progress");
  }
  inProgress.add(runId);
  try {
    return await doUndo(runId);
  } finally {
    inProgress.delete(runId);
  }
}

async function doUndo(runId: string) {
  const logs = await readLogs(); // newest first, so changes are undone in reverse order
  const runEntries = logs.filter((e) => e.runId === runId);

  if (runEntries.length === 0) {
    throw new UndoError(`Run ${runId} not found in the log`);
  }
  if (!runEntries.some((e) => e.action === "apply" && e.status === "ok")) {
    throw new UndoError(`Run ${runId} has nothing to undo`);
  }

  const remaining = remainingToUndo(runEntries, restoredKeysByRun(logs).get(runId));
  if (remaining.length === 0) {
    throw new UndoError(`Run ${runId} has already been fully undone`);
  }

  const current = await getCurrentVariantValues(
    remaining.map((e) => e.change.variantId)
  );

  const undoRunId = newRunId();
  const description = `undo of run ${runId}`;
  const toApply: Change[] = [];
  let skipped = 0;

  for (const entry of remaining) {
    const live = current.get(entry.change.variantId);
    let reason: string | undefined;

    if (!live) {
      reason = "variant no longer exists in the shop";
    } else {
      const actual = live[entry.change.field];
      if (!sameMoney(actual, entry.change.newValue)) {
        reason =
          `current value ${actual ?? "none"} differs from the value this run set ` +
          `(${entry.change.newValue ?? "none"}); changed outside the app`;
      }
    }

    if (reason) {
      skipped++;
      await appendLog(
        newLogEntry({
          runId: undoRunId,
          source: "manual",
          action: "undo",
          description,
          change: reversed(entry.change),
          status: "skipped",
          error: reason,
          revertsRunId: runId,
        })
      );
    } else {
      toApply.push(reversed(entry.change));
    }
  }

  const result =
    toApply.length > 0
      ? await applyChanges(toApply, {
          runId: undoRunId,
          description,
          action: "undo",
          revertsRunId: runId,
        })
      : { ok: 0, failed: 0 };

  return { undoRunId, count: remaining.length, skipped, ...result };
}