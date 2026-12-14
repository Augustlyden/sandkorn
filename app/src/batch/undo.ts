import { appendLog, newLogEntry, newRunId, readLogs } from "../log/logger.js";
import {
  getCurrentProductValues,
  getCurrentVariantValues,
  type ProductValues,
  type VariantValues,
} from "../shopify/variants.js";
import { applyChanges } from "./apply.js";
import { toCents } from "./money.js";
import { remainingToUndo, restoredKeysByRun } from "./runs.js";
import { formatTags, parseTags, sameTagSet } from "./tags.js";
import type { Change } from "./types.js";
import { stockKey, getCurrentStock } from "../shopify/variants.js";

export class UndoError extends Error {}

const inProgress = new Set<string>();

function sameMoney(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return a == null && b == null;
  return toCents(a) === toCents(b);
}

function reversed(change: Change): Change {
  return { ...change, oldValue: change.newValue, newValue: change.oldValue };
}

function mismatchText(actual: string | null, expected: string | null): string {
  return (
    `current value "${actual ?? "none"}" differs from the value this run set ` +
    `("${expected ?? "none"}"); changed outside the app`
  );
}

function findMismatch(
  change: Change,
  liveVariants: Map<string, VariantValues>,
  liveProducts: Map<string, ProductValues>,
  liveStock: Map<string, number>
): string | undefined {
  if (change.field === "inventory") {
    const actual = liveStock.get(stockKey(change.inventoryItemId, change.locationId));
    if (actual === undefined) return "stock level no longer exists in the shop";
    return actual === Number(change.newValue)
      ? undefined
      : mismatchText(String(actual), change.newValue);
  }

  if (change.variantId) {
    const live = liveVariants.get(change.variantId);
    if (!live) return "variant no longer exists in the shop";
    const actual = change.field === "compareAtPrice" ? live.compareAtPrice : live.price;
    return sameMoney(actual, change.newValue) ? undefined : mismatchText(actual, change.newValue);
  }

  const live = liveProducts.get(change.productId);
  if (!live) return "product no longer exists in the shop";

  if (change.field === "tags") {
    return sameTagSet(live.tags, parseTags(change.newValue))
      ? undefined
      : mismatchText(formatTags(live.tags), change.newValue);
  }
  return live.productType === (change.newValue ?? "")
    ? undefined
    : mismatchText(live.productType, change.newValue);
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
  const logs = await readLogs(); 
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

  const liveVariants = await getCurrentVariantValues(
  remaining.flatMap((e) =>
    e.change.variantId && e.change.field !== "inventory" ? [e.change.variantId] : []
  )
  );
  const liveProducts = await getCurrentProductValues(
    remaining.filter((e) => !e.change.variantId).map((e) => e.change.productId)
  );
  const liveStock = await getCurrentStock(
    remaining.flatMap((e) =>
      e.change.field === "inventory" && e.change.inventoryItemId
        ? [e.change.inventoryItemId]
        : []
    )
  );

  const undoRunId = newRunId();
  const description = `undo of run ${runId}`;
  const toApply: Change[] = [];
  let skipped = 0;

  for (const entry of remaining) {
    const reason = findMismatch(entry.change, liveVariants, liveProducts, liveStock);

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