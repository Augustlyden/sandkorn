export type ChangeField = "price" | "compareAtPrice" | "tags" | "productType";

export interface Change {
  productId: string;
  variantId: string | null; 
  field: ChangeField;
  oldValue: string | null;
  newValue: string | null;
}

export type TagMode = "add" | "remove" | "replace";

export type BatchInput =
  | { kind: "price"; tag: string; percent: number }
  | { kind: "tags"; tag: string; mode: TagMode; value: string; replacement: string }
  | { kind: "productType"; tag: string; value: string };