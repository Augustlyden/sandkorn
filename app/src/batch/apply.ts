import { graphql } from "../shopify/client.js";
import { appendLog, newLogEntry } from "../log/logger.js";
import type { LogAction, LogStatus } from "../log/types.js";
import type { Change } from "./types.js";

const UPDATE_VARIANTS_MUTATION = `
  mutation UpdateVariants($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants { id price compareAtPrice }
      userErrors { field message }
    }
  }
`;

interface ApplyOptions {
  runId: string;
  description: string;
  action?: LogAction;
  revertsRunId?: string;
}

function groupByProduct(changes: Change[]): Map<string, Change[]> {
  const groups = new Map<string, Change[]>();
  for (const change of changes) {
    const list = groups.get(change.productId) ?? [];
    list.push(change);
    groups.set(change.productId, list);
  }
  return groups;
}

function buildVariantInputs(changes: Change[]) {
  const byVariant = new Map<string, Record<string, unknown>>();
  for (const change of changes) {
    const input = byVariant.get(change.variantId) ?? { id: change.variantId };
    input[change.field] = change.newValue;
    byVariant.set(change.variantId, input);
  }
  return [...byVariant.values()];
}

export async function applyChanges(changes: Change[], options: ApplyOptions) {
  const { runId, description, action = "apply", revertsRunId } = options;
  let ok = 0;
  let failed = 0;

  for (const [productId, productChanges] of groupByProduct(changes)) {
    let status: LogStatus = "ok";
    let errorMessage: string | undefined;

    try {
      const data = await graphql<any>(UPDATE_VARIANTS_MUTATION, {
        productId,
        variants: buildVariantInputs(productChanges),
      });
      const userErrors = data.productVariantsBulkUpdate.userErrors;
      if (userErrors.length > 0) {
        status = "error";
        errorMessage = userErrors.map((e: any) => e.message).join("; ");
      }
    } catch (err: any) {
      status = "error";
      errorMessage = err.message;
    }

    for (const change of productChanges) {
      await appendLog(
        newLogEntry({
          runId,
          source: "manual",
          action,
          description,
          change,
          status,
          error: errorMessage,
          revertsRunId,
        })
      );
    }

    if (status === "ok") ok++;
    else failed++;
  }

  return { ok, failed };
}