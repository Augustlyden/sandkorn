import { readLogs, readLogsByRun, newRunId } from "../log/logger.js";
import { applyChanges } from "./apply.js";
import type { Change } from "./types.js";

export class UndoError extends Error {}

export async function undoRun(runId: string) {
  const entries = await readLogsByRun(runId);
  if (entries.length === 0) {
    throw new UndoError(`Run ${runId} not found in the log`);
  }

  const allLogs = await readLogs();
  const alreadyUndone = allLogs.some(
    (e) => e.revertsRunId === runId && e.status === "ok"
  );
  if (alreadyUndone) {
    throw new UndoError(`Run ${runId} has already been undone`);
  }

  const applied = entries.filter(
    (e) => e.action === "apply" && e.status === "ok"
  );
  if (applied.length === 0) {
    throw new UndoError(`Run ${runId} has nothing to undo`);
  }

  const reversed: Change[] = applied.map((e) => ({
    productId: e.change.productId,
    variantId: e.change.variantId,
    field: e.change.field,
    oldValue: e.change.newValue,
    newValue: e.change.oldValue,
  }));

  const undoRunId = newRunId();
  const result = await applyChanges(reversed, {
    runId: undoRunId,
    description: `undo of run ${runId}`,
    action: "undo",
    revertsRunId: runId,
  });

  return { undoRunId, count: reversed.length, ...result };
}