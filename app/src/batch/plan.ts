import type { Product } from "../shopify/products.js";
import type { Change } from "./types.js";
import { applyPercent } from "./money.js";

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