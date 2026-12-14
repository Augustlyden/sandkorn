import { graphql } from "../shopify/client.js";
import { appendLog, newLogEntry } from "../log/logger.js";
import type { LogAction, LogStatus } from "../log/types.js";
import { parseTags } from "./tags.js";
import type { Change } from "./types.js";
import { randomUUID } from "node:crypto";

const UPDATE_VARIANTS_MUTATION = `
  mutation UpdateVariants($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants { id price compareAtPrice }
      userErrors { field message }
    }
  }
`;

const UPDATE_PRODUCT_MUTATION = `
  mutation UpdateProduct($product: ProductUpdateInput!) {
    productUpdate(product: $product) {
      product { id tags productType }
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

interface Outcome {
  status: LogStatus;
  error?: string;
}

function isVariantChange(change: Change): boolean {
  return change.field === "price" || change.field === "compareAtPrice";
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
    if (!change.variantId) continue;
    const input = byVariant.get(change.variantId) ?? { id: change.variantId };
    input[change.field] = change.newValue;
    byVariant.set(change.variantId, input);
  }
  return [...byVariant.values()];
}

function buildProductInput(productId: string, changes: Change[]) {
  const input: Record<string, unknown> = { id: productId };
  for (const change of changes) {
    if (change.field === "tags") input.tags = parseTags(change.newValue);
    if (change.field === "productType") input.productType = change.newValue ?? "";
  }
  return input;
}

async function send(
  mutation: string,
  variables: Record<string, unknown>,
  resultKey: string
): Promise<Outcome> {
  try {
    const data = await graphql<any>(mutation, variables);
    const userErrors = data[resultKey].userErrors;
    if (userErrors.length > 0) {
      return { status: "error", error: userErrors.map((e: any) => e.message).join("; ") };
    }
    return { status: "ok" };
  } catch (err: any) {
    return { status: "error", error: err.message };
  }
}

function setInventoryMutation(idempotencyKey: string): string {
  return `
    mutation SetInventory($input: InventorySetQuantitiesInput!) {
      inventorySetQuantities(input: $input) @idempotent(key: "${idempotencyKey}") {
        inventoryAdjustmentGroup { id }
        userErrors { field message }
      }
    }
  `;
}

function buildInventoryInput(changes: Change[]) {
  return {
    name: "available",
    reason: "correction",
    quantities: changes.map((c) => ({
      inventoryItemId: c.inventoryItemId,
      locationId: c.locationId,
      quantity: Number(c.newValue),
      // Shopify only writes if the shop still holds this value
      changeFromQuantity: Number(c.oldValue),
    })),
  };
}

export async function applyChanges(changes: Change[], options: ApplyOptions) {
  const { runId, description, action = "apply", revertsRunId } = options;
  let ok = 0;
  let failed = 0;

  for (const [productId, productChanges] of groupByProduct(changes)) {
    const parts: Array<{ changes: Change[]; outcome: Outcome }> = [];

    const variantChanges = productChanges.filter(
      (c) => c.field === "price" || c.field === "compareAtPrice"
    );
    if (variantChanges.length > 0) {
      parts.push({
        changes: variantChanges,
        outcome: await send(
          UPDATE_VARIANTS_MUTATION,
          { productId, variants: buildVariantInputs(variantChanges) },
          "productVariantsBulkUpdate"
        ),
      });
    }

    const inventoryChanges = productChanges.filter((c) => c.field === "inventory");
    if (inventoryChanges.length > 0) {
      parts.push({
        changes: inventoryChanges,
        outcome: await send(
          setInventoryMutation(randomUUID()),
          { input: buildInventoryInput(inventoryChanges) },
          "inventorySetQuantities"
        ),
      });
    }

    const productFieldChanges = productChanges.filter(
      (c) => c.field === "tags" || c.field === "productType"
    );
    if (productFieldChanges.length > 0) {
      parts.push({
        changes: productFieldChanges,
        outcome: await send(
          UPDATE_PRODUCT_MUTATION,
          { product: buildProductInput(productId, productFieldChanges) },
          "productUpdate"
        ),
      });
    }

    for (const part of parts) {
      for (const change of part.changes) {
        await appendLog(
          newLogEntry({
            runId,
            source: "manual",
            action,
            description,
            change,
            status: part.outcome.status,
            error: part.outcome.error,
            revertsRunId,
          })
        );
      }
    }

    if (parts.some((p) => p.outcome.status === "error")) failed++;
    else ok++;
  }

  return { ok, failed };
}