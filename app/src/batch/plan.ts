import type { Product } from "../shopify/products.js";
import type { BatchInput, Change, StockMode, TagMode } from "./types.js";
import { applyPercent } from "./money.js";
import { addTag, formatTags, hasTag, removeTag, sameTagSet } from "./tags.js";

export function planPriceChange(products: Product[], percent: number): Change[] {
  const changes: Change[] = [];

  for (const product of products) {
    for (const variant of product.variants) {
      if (variant.compareAtPrice !== null) continue;

      const newPrice = applyPercent(variant.price, percent);
      if (newPrice === variant.price) continue;

      changes.push({
        productId: product.id,
        variantId: variant.id,
        field: "price",
        oldValue: variant.price,
        newValue: newPrice,
      });
      changes.push({
        productId: product.id,
        variantId: variant.id,
        field: "compareAtPrice",
        oldValue: null,
        newValue: variant.price,
      });
    }
  }

  return changes;
}

export function planTagChange(
  products: Product[],
  mode: TagMode,
  value: string,
  replacement: string
): Change[] {
  const changes: Change[] = [];

  for (const product of products) {
    let newTags = product.tags;
    if (mode === "add") {
      newTags = addTag(newTags, value);
    } else if (mode === "remove") {
      newTags = removeTag(newTags, value);
    } else if (hasTag(newTags, value)) {
      newTags = addTag(removeTag(newTags, value), replacement);
    }

    if (sameTagSet(newTags, product.tags)) continue; 

    changes.push({
      productId: product.id,
      variantId: null,
      field: "tags",
      oldValue: formatTags(product.tags),
      newValue: formatTags(newTags),
    });
  }
  return changes;
}

export function planProductTypeChange(products: Product[], value: string): Change[] {
  const changes: Change[] = [];
  for (const product of products) {
    if (product.productType === value) continue;
    changes.push({
      productId: product.id,
      variantId: null,
      field: "productType",
      oldValue: product.productType,
      newValue: value,
    });
  }
  return changes;
}

export function planBatch(products: Product[], input: BatchInput): Change[] {
  switch (input.kind) {
    case "price":
      return planPriceChange(products, input.percent);
    case "tags":
      return planTagChange(products, input.mode, input.value, input.replacement);
    case "productType":
      return planProductTypeChange(products, input.value);
    case "inventory":
      return planInventoryChange(products, input.mode, input.amount);
  }
}

function applyStock(current: number, mode: StockMode, amount: number): number {
  switch (mode) {
    case "set":
      return amount;
    case "increase":
      return current + amount;
    case "decrease":
      return Math.max(0, current - amount);
  }
}

export function planInventoryChange(
  products: Product[],
  mode: StockMode,
  amount: number
): Change[] {
  const changes: Change[] = [];

  for (const product of products) {
    for (const variant of product.variants) {
      if (!variant.tracked) continue; 

      for (const level of variant.stock) {
        const newQuantity = applyStock(level.available, mode, amount);
        if (newQuantity === level.available) continue;

        changes.push({
          productId: product.id,
          variantId: variant.id,
          field: "inventory",
          oldValue: String(level.available),
          newValue: String(newQuantity),
          inventoryItemId: variant.inventoryItemId,
          locationId: level.locationId,
        });
      }
    }
  }
  return changes;
}